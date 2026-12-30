import { describe, expect, it } from 'vitest';
import { isLegacy } from './crypto';
import { addExercise, addLogs, removeAccount, type Entry } from './data';
import { GitHubError, type Backend } from './github';
import { migrate, newPassword, newUser, save, setup, unlock, type Change } from './store';
import legacy from './legacy.fixture.json';

const kdf = { memoryKiB: 1024, iterations: 1, parallelism: 1 };
const entry: Entry = { id: 'a', exerciseId: 'squat', weight: 80, unit: 'kg', reps: 5, sets: 3 };
const von = { username: 'von', password: 'pw' };
const sam = { username: 'sam', password: 'other' };

const logSquat: Change = (c) => ({
  ...c,
  journal: addLogs(addExercise(c.journal, { id: 'squat', name: 'Squat', muscle: 'Quads' }), new Date().toISOString(), [entry]),
});

function fake(initial: string | null = null, conflicts = 0) {
  let text = initial;
  let version = 0;
  const backend: Backend = {
    read: async () => (text === null ? null : { text, sha: String(version) }),
    write: async (_token, next, sha) => {
      if (conflicts-- > 0 || sha !== String(version)) throw new GitHubError(409, 'Conflict');
      text = next;
      version++;
    },
    create: async (_token, next) => {
      if (text !== null) throw new GitHubError(422, 'Exists');
      text = next;
    },
  };
  return backend;
}

describe('store', () => {
  it('creates once, then saves across a conflict', async () => {
    const backend = fake(null, 1);
    const { session } = await setup(backend, von, 'token', kdf);
    await expect(setup(backend, sam, 'token', kdf)).rejects.toThrow('already exists');
    await save(backend, session, 'token', logSquat);
    expect((await unlock(backend, von)).contents.journal.logs).toHaveLength(1);
  });

  it('lets only the superuser add users, and keeps their logs apart', async () => {
    const backend = fake();
    const owner = await setup(backend, von, 'token', kdf);
    const { change, added } = await newUser(owner.session.userId, '2', sam, kdf);
    await save(backend, owner.session, 'token', change, { added });

    const second = await unlock(backend, sam);
    await save(backend, second.session, 'token', logSquat);
    const kim = { username: 'kim', password: 'third' };
    const refused = await newUser('2', '3', kim, kdf);
    await expect(save(backend, second.session, 'token', refused.change, { added: refused.added })).rejects.toThrow('superuser');
    const third = await newUser(owner.session.userId, '3', kim, kdf);
    await save(backend, owner.session, 'token', third.change, { added: third.added });

    const mine = (await unlock(backend, von)).contents;
    expect(mine.journal.logs).toHaveLength(0);
    expect(mine.accounts.map((a) => a.username)).toEqual(['von', 'sam', 'kim']);
    expect((await unlock(backend, sam)).contents.journal.logs).toHaveLength(1);

    const taken = await newUser(owner.session.userId, '4', { username: 'SAM', password: 'x' }, kdf);
    await expect(save(backend, owner.session, 'token', taken.change, { added: taken.added })).rejects.toThrow('already');
    await expect(save(backend, second.session, 'token', (c) => removeAccount(c, '3', '2'))).rejects.toThrow('superuser');
    await save(backend, owner.session, 'token', (c) => removeAccount(c, '2', owner.session.userId));
    await expect(unlock(backend, sam)).rejects.toThrow('Wrong username');
    await expect(save(backend, second.session, 'token', logSquat)).rejects.toThrow('removed');
  });

  it('changes a password without losing logs', async () => {
    const backend = fake();
    const { session } = await setup(backend, von, 'token', kdf);
    const contents = await save(backend, session, 'token', logSquat);
    const { change, added, next } = await newPassword(contents, session.userId, 'fresh', kdf);
    await save(backend, session, 'token', change, { added, next });
    await expect(unlock(backend, von)).rejects.toThrow('Wrong username');
    await expect(save(backend, session, 'token', logSquat)).rejects.toThrow('password was changed');
    expect((await unlock(backend, { username: 'von', password: 'fresh' })).contents.journal.logs).toHaveLength(1);
  });

  it('migrates a file with profiles into a login for each', async () => {
    const backend = fake(JSON.stringify(legacy));
    await expect(migrate(backend, 'wrong', {}, kdf)).rejects.toThrow('Wrong password');
    await expect(migrate(backend, 'old-pw', { default: von }, kdf)).rejects.toThrow('no login');
    expect(isLegacy((await backend.read())!.text)).toBe(true);

    await migrate(backend, 'old-pw', { default: von, g: sam }, kdf);
    const owner = (await unlock(backend, von)).contents;
    expect(owner.githubToken).toBe('token');
    expect(owner.accounts.map((a) => [a.username, a.superuser])).toEqual([['von', true], ['sam', false]]);
    expect(owner.journal.logs).toEqual([expect.objectContaining({ id: 'a', weight: 80 })]);
    expect((await unlock(backend, sam)).contents.journal).toMatchObject({ unit: 'kg', logs: [] });
  });
});
