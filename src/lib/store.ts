import {
  createUser,
  decryptAccounts,
  encryptAccounts,
  openFile,
  openRecordJournal,
  readRecords,
  sealFile,
  unlockAccounts,
  type KdfParams,
  type Session,
  type UserRecord,
} from './crypto';
import {
  addAccount,
  addUser,
  FIRST_ID,
  newJournal,
  upgradeJournal,
  type Account,
  type Contents,
  type Journal,
  type Log,
  type Shared,
} from './data';
import { GitHubError, type Backend, type Writes } from './github';
import { ACCOUNTS, profilePath, SINGLE_FILE, userFolder, yearPath } from './paths';

export type Change = (contents: Contents) => Contents;

export interface Unlocked {
  session: Session;
  contents: Contents;
  /** Set when the latest copy could not be read. */
  warning?: string;
}

export interface Login {
  username: string;
  password: string;
}

/** A user's profile file. The logs are in a file per year, so that a save stays small. */
type StoredProfile = Pick<Journal, 'unit' | 'exercises'> & { routines?: Journal['routines']; years: string[] };

type Read = (path: string) => Promise<string | null>;

const account = (record: UserRecord, superuser: boolean): Account => ({
  id: record.id,
  username: record.username,
  superuser,
  publicKey: record.publicKey,
});

function byYear(logs: Log[]): Map<string, Log[]> {
  const years = new Map<string, Log[]>();
  for (const log of logs) {
    const year = log.performedAt.slice(0, 4);
    years.set(year, [...(years.get(year) ?? []), log]);
  }
  return years;
}

/** A user's files before encryption, by path. */
function toFiles(id: string, { unit, exercises, routines, logs }: Journal) {
  const years = byYear(logs);
  const profile: StoredProfile = { unit, exercises, routines, years: [...years.keys()].sort() };
  return new Map<string, unknown>([
    [profilePath(id), profile],
    ...[...years].map(([year, entries]) => [yearPath(id, year), entries] as const),
  ]);
}

async function readJournal(session: Session, read: Read): Promise<Journal> {
  const path = profilePath(session.userId);
  const text = await read(path);
  // A new user has no files until their first save.
  if (!text) return newJournal();
  const { unit, exercises, routines = [], years } = await openFile<StoredProfile>(session, path, text);
  const logs = await Promise.all(
    years.map(async (year) => {
      const file = yearPath(session.userId, year);
      const found = await read(file);
      if (!found) throw new Error(`The logs for ${year} are missing.`);
      return openFile<Log[]>(session, file, found);
    }),
  );
  return upgradeJournal({ unit, exercises, routines, logs: logs.flat() });
}

/** The latest commit, and a way to read the files in it. */
async function snapshot(backend: Backend, token: string) {
  const head = await backend.head(token);
  const files = await backend.files(token, head);
  const read: Read = async (path) => {
    const id = files[path];
    return id ? backend.blob(token, id) : null;
  };
  return { head, files, read };
}

async function retrying<T>(attempt: () => Promise<T>): Promise<T> {
  for (let tries = 1; ; tries++) {
    try {
      return await attempt();
    } catch (error) {
      const conflict = error instanceof GitHubError && error.status === 409;
      if (!conflict || tries === 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, tries * 500));
    }
  }
}

/**
 * The latest data. What is still in the single file is moved first, in one commit: the file
 * becomes the accounts file, and this user's journal goes to their own files. Others move when
 * they next log in.
 */
async function current(backend: Backend, session: Session, token: string) {
  const found = await snapshot(backend, token);
  const accounts = await found.read(ACCOUNTS);
  const text = accounts ?? (await found.read(SINGLE_FILE));
  if (!text) throw new Error('The data file could not be found.');
  const shared = await decryptAccounts(text, session);
  const records = readRecords(text);
  const mine = records.find((r) => r.id === session.userId)!;
  const stored = await openRecordJournal(session, mine);
  const journal = stored && upgradeJournal(stored);
  if (accounts && !journal) return { ...found, shared, records };

  const writes: Writes = {};
  if (journal) {
    delete mine.journal;
    for (const [path, value] of toFiles(session.userId, journal)) writes[path] = await sealFile(session, path, value);
  }
  writes[ACCOUNTS] = await encryptAccounts(shared, records);
  if (found.files[SINGLE_FILE]) writes[SINGLE_FILE] = null;
  await backend.commit(token, writes, found.head);
  return { ...(await snapshot(backend, token)), shared, records };
}

const readAccounts = async (read: Read) => (await read(ACCOUNTS)) ?? (await read(SINGLE_FILE));

export async function exists(backend: Backend): Promise<boolean> {
  return (await readAccounts((path) => backend.readPublic(path))) !== null;
}

/** Creates the data branch with its first user, the superuser. */
export async function setup(backend: Backend, login: Login, token: string, kdf?: KdfParams): Promise<Unlocked> {
  const { record, session } = await createUser(FIRST_ID, login.username, login.password, kdf);
  const shared = addAccount<Shared>({ githubToken: token, accounts: [] }, account(record, true));
  try {
    await backend.create(token, { [ACCOUNTS]: await encryptAccounts(shared, [record]) });
  } catch (error) {
    if (error instanceof GitHubError && error.status === 422) {
      throw new Error('The data branch already exists. Reload the page to log in.');
    }
    throw error;
  }
  return { session, contents: { ...shared, journal: newJournal() } };
}

/** Logs in against the public copy, then uses the token inside it to fetch the latest one. */
export async function unlock(backend: Backend, { username, password }: Login): Promise<Unlocked> {
  const readPublic: Read = (path) => backend.readPublic(path);
  const text = await readAccounts(readPublic);
  if (!text) throw new Error('The data file could not be found.');
  const { session, shared, record } = await unlockAccounts(text, username, password);
  const token = shared.githubToken;

  try {
    const latest = await retrying(() => current(backend, session, token));
    return { session, contents: { ...latest.shared, journal: await readJournal(session, latest.read) } };
  } catch (error) {
    // Refused logins must not fall back to the public copy.
    if (!(error instanceof GitHubError) && !(error instanceof TypeError)) throw error;
    const stored = await openRecordJournal(session, record);
    const journal = stored ? upgradeJournal(stored) : await readJournal(session, readPublic);
    const warning = 'Could not check GitHub for the latest copy. If saving fails, the token may need replacing.';
    return { session, contents: { ...shared, journal }, warning };
  }
}

/**
 * Applies a change on top of the latest saved data, so that two devices do not overwrite each
 * other, and writes only the files that changed. `added` holds records for new users, or a new
 * one for a changed password.
 */
export async function save(
  backend: Backend,
  session: Session,
  token: string,
  change: Change,
  { next = session, added = [] }: { next?: Session; added?: UserRecord[] } = {},
): Promise<Contents> {
  return retrying(async () => {
    const { head, files, read, shared, records } = await current(backend, session, token);
    const before: Contents = { ...shared, journal: await readJournal(session, read) };
    const contents = change(before);
    const writes: Writes = {};

    const { githubToken, accounts } = contents;
    const sharedChanged = JSON.stringify({ githubToken, accounts }) !== JSON.stringify(shared);
    if (sharedChanged || added.length) {
      writes[ACCOUNTS] = await encryptAccounts({ githubToken, accounts }, [...added, ...records]);
    }

    // A new password means a new key, so every file of one's own is written again.
    const rekeyed = next !== session;
    const old = toFiles(session.userId, before.journal);
    const updated = toFiles(session.userId, contents.journal);
    for (const [path, value] of updated) {
      if (rekeyed || JSON.stringify(value) !== JSON.stringify(old.get(path))) {
        writes[path] = await sealFile(next, path, value);
      }
    }
    for (const path of old.keys()) if (!updated.has(path) && files[path]) writes[path] = null;

    // Removed users take their files with them.
    for (const { id } of shared.accounts) {
      if (accounts.some((a) => a.id === id)) continue;
      for (const path of Object.keys(files)) if (path.startsWith(userFolder(id))) writes[path] = null;
    }

    // The change may have replaced the token, so write with the one it returned.
    if (Object.keys(writes).length) await backend.commit(githubToken, writes, head);
    return contents;
  });
}

/** A change that adds a user, with the record to save alongside it. */
export async function newUser(actingId: string, id: string, { username, password }: Login, kdf?: KdfParams) {
  const { record } = await createUser(id, username, password, kdf);
  const change: Change = (contents) => addUser(contents, account(record, false), actingId);
  return { change, added: [record] };
}

/** A change of one's own password. It also replaces the key pair, shutting the old password out. */
export async function newPassword(contents: Contents, userId: string, password: string, kdf?: KdfParams) {
  const me = contents.accounts.find((a) => a.id === userId);
  if (!me) throw new Error('This user has been removed.');
  const { record, session } = await createUser(userId, me.username, password, kdf);
  const change: Change = (latest) => ({
    ...latest,
    accounts: latest.accounts.map((a) => (a.id === userId ? { ...a, publicKey: record.publicKey } : a)),
  });
  return { change, added: [record], next: session };
}
