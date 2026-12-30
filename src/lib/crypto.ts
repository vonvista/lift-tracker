/**
 * The data files are public, so everything in them but the usernames is encrypted with AES-256-GCM.
 *
 * - Each user's own files are sealed with a key derived from their password (Argon2id).
 * - The GitHub token and user list are sealed with a new key on every save, wrapped for each
 *   user's ECDH public key, so saving never needs anyone else's password.
 */
import { argon2id } from 'hash-wasm';
import { findAccount, type Journal, type Shared } from './data';
import { fromBase64, fromUtf8, randomBytes, toBase64, utf8, type Bytes } from './encoding';

export interface KdfParams {
  memoryKiB: number;
  iterations: number;
  parallelism: number;
}

export const DEFAULT_KDF: KdfParams = { memoryKiB: 64 * 1024, iterations: 3, parallelism: 1 };

interface Sealed {
  iv: string;
  ct: string;
}

/** One user's part of the accounts file. The username is readable by anyone. */
export interface UserRecord {
  id: string;
  username: string;
  salt: string;
  kdf: KdfParams;
  publicKey: string;
  privateKey: Sealed;
  /** Only from when one file held everything; removed once it is moved to the user's own files. */
  journal?: Sealed;
}

interface AccountsFile {
  /** 2 is the same, but was the only file and held everyone's journal. */
  version: 2 | 3;
  users: UserRecord[];
  ephemeralKey: string;
  keys: (Sealed & { userId: string })[];
  shared: Sealed;
}

/** What is kept in memory after logging in, so the password itself is not. */
export interface Session {
  userId: string;
  /** Opens this user's files. */
  key: CryptoKey;
  /** Opens the data every user shares. */
  privateKey: CryptoKey;
  salt: string;
}

const ECDH = { name: 'ECDH', namedCurve: 'P-256' } as const;
const WRONG = 'Wrong username or password.';

async function passwordKey(password: string, salt: string, kdf: KdfParams): Promise<CryptoKey> {
  const hash = await argon2id({
    password: password.normalize('NFKC'),
    salt: fromBase64(salt),
    memorySize: kdf.memoryKiB,
    iterations: kdf.iterations,
    parallelism: kdf.parallelism,
    hashLength: 32,
    outputType: 'binary',
  });
  return aesKey(new Uint8Array(hash));
}

const aesKey = (raw: Bytes) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

const pipe = async (data: Bytes, stream: CompressionStream | DecompressionStream): Promise<Bytes> =>
  new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());

async function seal(key: CryptoKey, value: Bytes, context: string): Promise<Sealed> {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8(context) }, key, value);
  return { iv: toBase64(iv), ct: toBase64(ct) };
}

const unseal = async (key: CryptoKey, { iv, ct }: Sealed, context: string): Promise<Bytes> =>
  new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(iv), additionalData: utf8(context) }, key, fromBase64(ct)),
  );

// Compressed so that years of logs stay small.
const sealJson = async (key: CryptoKey, value: unknown, context: string) =>
  seal(key, await pipe(utf8(JSON.stringify(value)), new CompressionStream('gzip')), context);

const unsealJson = async <T>(key: CryptoKey, sealed: Sealed, context: string): Promise<T> =>
  JSON.parse(fromUtf8(await pipe(await unseal(key, sealed, context), new DecompressionStream('gzip')))) as T;

const contexts = {
  privateKey: (id: string, publicKey: string) => `lift-key:${id}:${publicKey}`,
  journal: (id: string) => `lift-journal:${id}`,
  file: (path: string) => `lift-file:${path}`,
  wrap: (id: string) => `lift-wrap:${id}`,
  shared: (ephemeralKey: string) => `lift-shared:2:${ephemeralKey}`,
};

/** Key that wraps one save's shared key for one user. */
async function wrappingKey(privateKey: CryptoKey, publicKey: string, salt: string, userId: string): Promise<CryptoKey> {
  const peer = await crypto.subtle.importKey('spki', fromBase64(publicKey), ECDH, false, []);
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, privateKey, 256);
  const material = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: fromBase64(salt), info: utf8(contexts.wrap(userId)) },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** A new login with its own keys, ready to be added to the accounts file. */
export async function createUser(
  id: string,
  username: string,
  password: string,
  kdf: KdfParams = DEFAULT_KDF,
): Promise<{ record: UserRecord; session: Session }> {
  const salt = toBase64(randomBytes(16));
  const key = await passwordKey(password, salt, kdf);
  const pair = await crypto.subtle.generateKey(ECDH, true, ['deriveBits']);
  const publicKey = toBase64(await crypto.subtle.exportKey('spki', pair.publicKey));
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  const record: UserRecord = {
    id,
    username: username.trim(),
    salt,
    kdf,
    publicKey,
    privateKey: await seal(key, pkcs8, contexts.privateKey(id, publicKey)),
  };
  const privateKey = await crypto.subtle.importKey('pkcs8', pkcs8, ECDH, false, ['deriveBits']);
  pkcs8.fill(0);
  return { record, session: { userId: id, key, privateKey, salt } };
}

/**
 * Writes the accounts file. `records` holds everyone's current records; those with no account
 * any more are dropped. The shared key is new every time, so a removed user cannot read
 * anything saved afterwards.
 */
export async function encryptAccounts({ githubToken, accounts }: Shared, records: UserRecord[]): Promise<string> {
  // Public keys come from the encrypted list, so that editing the file cannot add a reader.
  const users = accounts.map(({ id, publicKey }) => {
    const record = records.find((r) => r.id === id && r.publicKey === publicKey);
    if (!record) throw new Error('A user is missing from the data file.');
    return record;
  });

  const ephemeral = await crypto.subtle.generateKey(ECDH, true, ['deriveBits']);
  const ephemeralKey = toBase64(await crypto.subtle.exportKey('spki', ephemeral.publicKey));
  const rawKey = randomBytes(32);
  const keys = await Promise.all(
    accounts.map(async ({ id, publicKey }) => ({
      userId: id,
      ...(await seal(await wrappingKey(ephemeral.privateKey, publicKey, ephemeralKey, id), rawKey, contexts.wrap(id))),
    })),
  );
  const shared = await sealJson(await aesKey(rawKey), { githubToken, accounts } satisfies Shared, contexts.shared(ephemeralKey));
  rawKey.fill(0);
  return JSON.stringify({ version: 3, users, ephemeralKey, keys, shared } satisfies AccountsFile);
}

/** One of the user's own files. It only opens at the path it was written for. */
export const sealFile = async (session: Session, path: string, value: unknown): Promise<string> =>
  JSON.stringify(await sealJson(session.key, value, contexts.file(path)));

export const openFile = <T>(session: Session, path: string, text: string): Promise<T> =>
  unsealJson<T>(session.key, JSON.parse(text) as Sealed, contexts.file(path));

/** The journal still held in a record from when one file held everything. */
export const openRecordJournal = async (session: Session, record: UserRecord): Promise<Journal | undefined> =>
  record.journal && unsealJson<Journal>(session.key, record.journal, contexts.journal(record.id));

// The file is public input: refuse parameters that would freeze the browser.
function checkKdf({ memoryKiB, iterations, parallelism }: KdfParams) {
  if (!(memoryKiB <= 512 * 1024 && iterations <= 10 && parallelism <= 4)) {
    throw new Error('The data file has unsafe settings.');
  }
}

const unrecognised = () => new Error('The data file is not in a recognised format.');

function parse(text: string): AccountsFile {
  const file = JSON.parse(text) as AccountsFile;
  if (![2, 3].includes(file.version) || !Array.isArray(file.users) || !Array.isArray(file.keys) || !file.shared) {
    throw unrecognised();
  }
  file.users.forEach((u) => checkKdf(u.kdf));
  return file;
}

export const readRecords = (text: string): UserRecord[] => parse(text).users;

/** The token and user list. Throws if the user was removed or changed their password. */
export async function decryptAccounts(text: string, session: Session): Promise<Shared> {
  const file = parse(text);
  const { userId } = session;
  const record = file.users.find((u) => u.id === userId);
  const wrapped = file.keys.find((k) => k.userId === userId);
  if (!record || !wrapped) throw new Error('This user has been removed.');
  if (record.salt !== session.salt) throw new Error('The password was changed. Log in again with the new one.');

  const wrap = await wrappingKey(session.privateKey, file.ephemeralKey, file.ephemeralKey, userId);
  const rawKey = await unseal(wrap, wrapped, contexts.wrap(userId));
  const shared = await unsealJson<Shared>(await aesKey(rawKey), file.shared, contexts.shared(file.ephemeralKey));
  rawKey.fill(0);
  return shared;
}

export async function unlockAccounts(text: string, username: string, password: string) {
  const record = findAccount(parse(text).users, username);
  if (!record) throw new Error(WRONG);
  const key = await passwordKey(password, record.salt, record.kdf);
  let pkcs8: Bytes;
  try {
    pkcs8 = await unseal(key, record.privateKey, contexts.privateKey(record.id, record.publicKey));
  } catch {
    throw new Error(WRONG);
  }
  const privateKey = await crypto.subtle.importKey('pkcs8', pkcs8, ECDH, false, ['deriveBits']);
  pkcs8.fill(0);
  const session: Session = { userId: record.id, key, privateKey, salt: record.salt };
  return { session, record, shared: await decryptAccounts(text, session) };
}
