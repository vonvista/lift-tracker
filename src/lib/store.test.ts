import { describe, expect, it } from 'vitest';
import { addExercise, addLogs, removeAccount, removeLog, type Entry } from './data';
import { GitHubError, type Backend } from './github';
import { memoryBackend } from './memory';
import { ACCOUNTS, profilePath, SINGLE_FILE, yearPath } from './paths';
import { newPassword, newUser, save, setup, unlock, type Change } from './store';
import singleFile from './single-file.fixture.json';

const kdf = { memoryKiB: 1024, iterations: 1, parallelism: 1 };
const entry = (id: string): Entry => ({ id, exerciseId: 'squat', unit: 'kg', sets: [{ weight: 80, reps: 5 }] });
const von = { username: 'von', password: 'pw' };
const sam = { username: 'sam', password: 'other' };

const logSquat =
  (id: string, at = '2026-03-01T10:00:00.000Z'): Change =>
  (c) => ({
    ...c,
    journal: addLogs(addExercise(c.journal, { id: 'squat', name: 'Squat', muscle: 'Quads' }), at, [entry(id)]),
  });

const ids = (files: Map<string, { id: string }>) => Object.fromEntries([...files].map(([path, f]) => [path, f.id]));

describe('store', () => {
  it('keeps a file per year and writes only what changed', async () => {
    const { backend, files } = memoryBackend();
    const { session } = await setup(backend, von, 'token', kdf);
    await expect(setup(backend, sam, 'token', kdf)).rejects.toThrow('already exists');
    await save(backend, session, 'token', logSquat('a', '2025-03-01T10:00:00.000Z'));
    await save(backend, session, 'token', logSquat('b'));
    const before = ids(files);
    await save(backend, session, 'token', logSquat('c'));
    const after = ids(files);

    const changed = Object.keys(after).filter((path) => after[path] !== before[path]);
    expect(changed).toEqual([yearPath(session.userId, '2026')]);
    expect((await unlock(backend, von)).contents.journal.logs.map((l) => l.id)).toEqual(['a', 'b', 'c']);

    await save(backend, session, 'token', (c) => ({ ...c, journal: removeLog(c.journal, 'a') }));
    expect(files.has(yearPath(session.userId, '2025'))).toBe(false);
    expect((await unlock(backend, von)).contents.journal.logs).toHaveLength(2);
  });

  it('tries again when someone else saved first', async () => {
    const { backend } = memoryBackend();
    const { session } = await setup(backend, von, 'token', kdf);
    let conflicts = 1;
    const busy: Backend = {
      ...backend,
      commit: async (...args) => {
        if (conflicts-- > 0) throw new GitHubError(409, 'Conflict');
        await backend.commit(...args);
      },
    };
    await save(busy, session, 'token', logSquat('a'));
    expect((await unlock(backend, von)).contents.journal.logs).toHaveLength(1);
  });

  it('lets only the superuser add users, keeps logs apart, and removes a user with their files', async () => {
    const { backend, files } = memoryBackend();
    const owner = await setup(backend, von, 'token', kdf);
    const { change, added } = await newUser(owner.session.userId, '2', sam, kdf);
    await save(backend, owner.session, 'token', change, { added });

    const second = await unlock(backend, sam);
    await save(backend, second.session, 'token', logSquat('a'));
    const refused = await newUser('2', '3', { username: 'kim', password: 'third' }, kdf);
    await expect(save(backend, second.session, 'token', refused.change, { added: refused.added })).rejects.toThrow('superuser');

    expect((await unlock(backend, von)).contents.journal.logs).toHaveLength(0);
    expect((await unlock(backend, sam)).contents.journal.logs).toHaveLength(1);

    await save(backend, owner.session, 'token', (c) => removeAccount(c, '2', owner.session.userId));
    expect([...files.keys()]).toEqual([ACCOUNTS]);
    await expect(unlock(backend, sam)).rejects.toThrow('Wrong username');
    await expect(save(backend, second.session, 'token', logSquat('b'))).rejects.toThrow('removed');
  });

  it('changes a password without losing logs from any year', async () => {
    const { backend } = memoryBackend();
    const { session } = await setup(backend, von, 'token', kdf);
    await save(backend, session, 'token', logSquat('a', '2025-03-01T10:00:00.000Z'));
    const contents = await save(backend, session, 'token', logSquat('b'));
    const { change, added, next } = await newPassword(contents, session.userId, 'fresh', kdf);
    await save(backend, session, 'token', change, { added, next });
    await expect(unlock(backend, von)).rejects.toThrow('Wrong username');
    await expect(save(backend, session, 'token', logSquat('c'))).rejects.toThrow('password was changed');
    expect((await unlock(backend, { username: 'von', password: 'fresh' })).contents.journal.logs).toHaveLength(2);
  });

  it('moves each user out of the single file when they first log in', async () => {
    const { backend, files } = memoryBackend({ [SINGLE_FILE]: JSON.stringify(singleFile) });
    await expect(unlock(backend, { username: 'von', password: 'wrong' })).rejects.toThrow('Wrong username');
    expect([...files.keys()]).toEqual([SINGLE_FILE]);

    const owner = await unlock(backend, von);
    expect(owner.warning).toBeUndefined();
    expect(owner.contents.journal.logs.map((l) => l.id)).toEqual(['a', 'b']);
    // Saved with one set of numbers for all sets, and read back as separate sets.
    expect(owner.contents.journal.logs[0]?.sets).toEqual(Array.from({ length: 3 }, () => ({ weight: 80, reps: 5 })));
    expect([...files.keys()].sort()).toEqual(
      [ACCOUNTS, yearPath('default', '2025'), yearPath('default', '2026'), profilePath('default')].sort(),
    );

    // Sam's journal waits in the accounts file through other people's saves.
    await save(backend, owner.session, 'token', logSquat('c'));
    const second = await unlock(backend, sam);
    expect(second.contents.journal.unit).toBe('kg');
    expect(files.has(profilePath('2'))).toBe(true);
    expect(files.get(ACCOUNTS)!.text).not.toContain('"journal"');
    expect((await unlock(backend, von)).contents.journal.logs).toHaveLength(3);
  });

  it('shows the public copy when GitHub cannot be reached with the token', async () => {
    const { backend } = memoryBackend({ [SINGLE_FILE]: JSON.stringify(singleFile) });
    const offline: Backend = { ...backend, head: async () => Promise.reject(new GitHubError(401, 'Bad credentials')) };
    const unmoved = await unlock(offline, von);
    expect(unmoved.warning).toContain('Could not check');
    expect(unmoved.contents.journal.logs).toHaveLength(2);
    await unlock(backend, von);
    expect((await unlock(offline, von)).contents.journal.logs).toHaveLength(2);
  });
});
