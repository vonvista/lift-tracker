import { describe, expect, it } from 'vitest';
import { addExercise, addLogs, inProfile, type Entry } from './data';
import { GitHubError, type Backend } from './github';
import { save, setup, unlock } from './store';

const kdf = { memoryKiB: 1024, iterations: 1, parallelism: 1 };
const entry: Entry = { id: 'a', exerciseId: 'squat', weight: 80, unit: 'kg', reps: 5, sets: 3 };

function fake(conflicts = 0) {
  let text: string | null = null;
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
    const backend = fake(1);
    const { session } = await setup(backend, 'pw', 'token', kdf);
    await expect(setup(backend, 'other', 'token', kdf)).rejects.toThrow('already exists');
    await save(backend, session, 'token', (c) =>
      inProfile(c, 'default', (p) =>
        addLogs(addExercise(p, { id: 'squat', name: 'Squat', muscle: 'Quads' }), new Date().toISOString(), [entry]),
      ),
    );
    expect((await unlock(backend, 'pw')).contents.profiles[0]?.logs).toHaveLength(1);
  });
});
