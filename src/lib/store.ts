import { createSession, decrypt, encrypt, unlockFile, type KdfParams, type Session } from './crypto';
import { emptyContents, type Contents } from './data';
import { GitHubError, type Backend } from './github';

export type Change = (contents: Contents) => Contents;

export interface Unlocked {
  session: Session;
  contents: Contents;
  /** Set when the latest copy could not be read. */
  warning?: string;
}

export async function setup(backend: Backend, password: string, token: string, kdf?: KdfParams): Promise<Unlocked> {
  const session = await createSession(password, kdf);
  const contents = emptyContents(token);
  try {
    await backend.create(token, await encrypt(contents, session));
  } catch (error) {
    if (error instanceof GitHubError && error.status === 422) {
      throw new Error('The data branch already exists. Reload the page to unlock it.');
    }
    throw error;
  }
  return { session, contents };
}

/** Opens the public copy, then uses the token inside it to fetch the latest one. */
export async function unlock(backend: Backend, password: string): Promise<Unlocked> {
  const stored = await backend.read();
  if (!stored) throw new Error('The data file could not be found.');
  const { session, contents } = await unlockFile(stored.text, password);

  let latest: string | undefined;
  try {
    latest = (await backend.read(contents.githubToken))?.text;
  } catch {
    // Handled below.
  }
  if (!latest) {
    const warning = 'Could not check GitHub for the latest copy. If saving fails, replace the token in Settings.';
    return { session, contents, warning };
  }
  return { session, contents: await decrypt(latest, session) };
}

/**
 * Applies a change on top of the latest saved data, so that two devices do not overwrite
 * each other. `next` re-encrypts under a different password.
 */
export async function save(
  backend: Backend,
  session: Session,
  token: string,
  change: Change,
  next: Session = session,
): Promise<Contents> {
  for (let attempt = 1; ; attempt++) {
    const stored = await backend.read(token);
    if (!stored?.sha) throw new Error('The data file could not be found.');
    const contents = change(await decrypt(stored.text, session));
    try {
      // The change may have replaced the token, so write with the one it returned.
      await backend.write(contents.githubToken, await encrypt(contents, next), stored.sha);
      return contents;
    } catch (error) {
      const conflict = error instanceof GitHubError && error.status === 409;
      if (!conflict || attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 500));
    }
  }
}
