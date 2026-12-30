import {
  createUser,
  decrypt,
  encrypt,
  readRecords,
  unlockFile,
  unlockLegacy,
  type KdfParams,
  type Session,
  type UserRecord,
} from './crypto';
import { addAccount, addUser, FIRST_ID, newJournal, type Account, type Contents, type LegacyContents } from './data';
import { GitHubError, type Backend } from './github';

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

const account = (record: UserRecord, superuser: boolean): Account => ({
  id: record.id,
  username: record.username,
  superuser,
  publicKey: record.publicKey,
});

async function readPublic(backend: Backend) {
  const stored = await backend.read();
  if (!stored) throw new Error('The data file could not be found.');
  return stored.text;
}

/** Creates the data file with its first user, the superuser. */
export async function setup(backend: Backend, login: Login, token: string, kdf?: KdfParams): Promise<Unlocked> {
  const { record, session } = await createUser(FIRST_ID, login.username, login.password, newJournal(), kdf);
  const contents = addAccount<Contents>({ githubToken: token, accounts: [], journal: newJournal() }, account(record, true));
  try {
    await backend.create(token, await encrypt(contents, session, [record]));
  } catch (error) {
    if (error instanceof GitHubError && error.status === 422) {
      throw new Error('The data branch already exists. Reload the page to log in.');
    }
    throw error;
  }
  return { session, contents };
}

/** Opens the public copy, then uses the token inside it to fetch the latest one. */
export async function unlock(backend: Backend, { username, password }: Login): Promise<Unlocked> {
  const { session, contents } = await unlockFile(await readPublic(backend), username, password);

  let latest: string | undefined;
  try {
    latest = (await backend.read(contents.githubToken))?.text;
  } catch {
    // Handled below.
  }
  if (!latest) {
    const warning = 'Could not check GitHub for the latest copy. If saving fails, the token may need replacing.';
    return { session, contents, warning };
  }
  return { session, contents: await decrypt(latest, session) };
}

/** The old file's profiles, so that each can be given a login. */
export const openLegacy = async (backend: Backend, password: string): Promise<LegacyContents> =>
  unlockLegacy(await readPublic(backend), password);

/**
 * Rewrites an old file with a login for each profile, in a single write. `logins` is keyed by
 * profile id. Returns the superuser, logged in.
 */
export async function migrate(
  backend: Backend,
  oldPassword: string,
  logins: Record<string, Login>,
  kdf?: KdfParams,
): Promise<Unlocked> {
  const { githubToken } = await openLegacy(backend, oldPassword);
  // Only the latest copy will do: migrating an older one would lose logs.
  const stored = await backend.read(githubToken);
  if (!stored?.sha) throw new Error('The data file could not be found.');
  const { profiles } = await unlockLegacy(stored.text, oldPassword);

  const owner = profiles.find((p) => p.id === FIRST_ID) ?? profiles[0];
  if (!owner) throw new Error('The data has no profiles.');
  const users = await Promise.all(
    profiles.map(async ({ id, name, ...journal }) => {
      const login = logins[id];
      if (!login) throw new Error(`${name} has no login yet. Reload the page and try again.`);
      return { journal, ...(await createUser(id, login.username, login.password, journal, kdf)) };
    }),
  );
  const mine = users.find((u) => u.record.id === owner.id)!;
  const contents = users.reduce<Contents>(
    (all, { record }) => addAccount(all, account(record, record.id === owner.id)),
    { githubToken, accounts: [], journal: mine.journal },
  );
  await backend.write(githubToken, await encrypt(contents, mine.session, users.map((u) => u.record)), stored.sha);
  return { session: mine.session, contents };
}

/**
 * Applies a change on top of the latest saved data, so that two devices do not overwrite
 * each other. `added` holds records for new users, or a new one for a changed password.
 */
export async function save(
  backend: Backend,
  session: Session,
  token: string,
  change: Change,
  { next = session, added = [] }: { next?: Session; added?: UserRecord[] } = {},
): Promise<Contents> {
  for (let attempt = 1; ; attempt++) {
    const stored = await backend.read(token);
    if (!stored?.sha) throw new Error('The data file could not be found.');
    const contents = change(await decrypt(stored.text, session));
    const records = [...added, ...readRecords(stored.text)];
    try {
      // The change may have replaced the token, so write with the one it returned.
      await backend.write(contents.githubToken, await encrypt(contents, next, records), stored.sha);
      return contents;
    } catch (error) {
      const conflict = error instanceof GitHubError && error.status === 409;
      if (!conflict || attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 500));
    }
  }
}

/** A change that adds a user, with the record to save alongside it. */
export async function newUser(actingId: string, id: string, { username, password }: Login, kdf?: KdfParams) {
  const { record } = await createUser(id, username, password, newJournal(), kdf);
  const change: Change = (contents) => addUser(contents, account(record, false), actingId);
  return { change, added: [record] };
}

/** A change of one's own password. It also replaces the key pair, shutting the old password out. */
export async function newPassword(contents: Contents, userId: string, password: string, kdf?: KdfParams) {
  const me = contents.accounts.find((a) => a.id === userId);
  if (!me) throw new Error('This user has been removed.');
  const { record, session } = await createUser(userId, me.username, password, contents.journal, kdf);
  const change: Change = (latest) => ({
    ...latest,
    accounts: latest.accounts.map((a) => (a.id === userId ? { ...a, publicKey: record.publicKey } : a)),
  });
  return { change, added: [record], next: session };
}
