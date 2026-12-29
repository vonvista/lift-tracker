/**
 * The data file is public, so everything in it is encrypted: AES-256-GCM with a key
 * derived from the password (Argon2id), and a fresh IV for every save.
 */
import { argon2id } from 'hash-wasm';
import { upgrade, type Contents } from './data';
import { fromBase64, fromUtf8, randomBytes, toBase64, utf8, type Bytes } from './encoding';

export interface KdfParams {
  memoryKiB: number;
  iterations: number;
  parallelism: number;
}

export const DEFAULT_KDF: KdfParams = { memoryKiB: 64 * 1024, iterations: 3, parallelism: 1 };

interface DataFile {
  version: 1;
  kdf: KdfParams;
  salt: string;
  iv: string;
  data: string;
}

/** What is kept in memory after unlocking, so the password itself is not. */
export interface Session {
  key: CryptoKey;
  kdf: KdfParams;
  salt: string;
}

export async function createSession(
  password: string,
  kdf: KdfParams = DEFAULT_KDF,
  salt = toBase64(randomBytes(16)),
): Promise<Session> {
  const hash = await argon2id({
    password: password.normalize('NFKC'),
    salt: fromBase64(salt),
    memorySize: kdf.memoryKiB,
    iterations: kdf.iterations,
    parallelism: kdf.parallelism,
    hashLength: 32,
    outputType: 'binary',
  });
  const key = await crypto.subtle.importKey('raw', new Uint8Array(hash), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { key, kdf, salt };
}

const pipe = async (data: Bytes, stream: CompressionStream | DecompressionStream): Promise<Bytes> =>
  new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());

const context = ({ version, kdf, salt }: Pick<DataFile, 'version' | 'kdf' | 'salt'>) =>
  utf8(JSON.stringify([version, kdf.memoryKiB, kdf.iterations, kdf.parallelism, salt]));

export async function encrypt(contents: Contents, { key, kdf, salt }: Session): Promise<string> {
  const header = { version: 1 as const, kdf, salt };
  const iv = randomBytes(12);
  // Compressed so that years of logs stay small.
  const plain = await pipe(utf8(JSON.stringify(contents)), new CompressionStream('gzip'));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: context(header) }, key, plain);
  return JSON.stringify({ ...header, iv: toBase64(iv), data: toBase64(data) } satisfies DataFile);
}

function parse(text: string): DataFile {
  const file = JSON.parse(text) as DataFile;
  if (file.version !== 1 || !file.kdf || !file.salt || !file.iv || !file.data) {
    throw new Error('The data file is not in a recognised format.');
  }
  // The file is public input: refuse parameters that would freeze the browser.
  const { memoryKiB, iterations, parallelism } = file.kdf;
  if (!(memoryKiB <= 512 * 1024 && iterations <= 10 && parallelism <= 4)) {
    throw new Error('The data file has unsafe settings.');
  }
  return file;
}

async function open(file: DataFile, key: CryptoKey): Promise<Contents> {
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(file.iv), additionalData: context(file) },
    key,
    fromBase64(file.data),
  );
  return upgrade(JSON.parse(fromUtf8(await pipe(new Uint8Array(plain), new DecompressionStream('gzip')))));
}

/** Decrypts with an unlocked session. Throws if the password has changed since. */
export async function decrypt(text: string, session: Session): Promise<Contents> {
  const file = parse(text);
  if (file.salt !== session.salt) throw new Error('The password was changed. Lock and unlock with the new one.');
  return open(file, session.key);
}

export async function unlockFile(text: string, password: string) {
  const file = parse(text);
  const session = await createSession(password, file.kdf, file.salt);
  try {
    return { session, contents: await open(file, session.key) };
  } catch {
    throw new Error('Wrong password.');
  }
}
