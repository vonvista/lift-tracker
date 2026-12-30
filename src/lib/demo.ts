/** An in-memory stand-in for GitHub with made-up data, for development only (`?demo`). */
import { createUser, encrypt } from './crypto';
import { addExercise, addLogs, newJournal, type Entry, type Muscle } from './data';
import { addDays } from './dates';
import { GitHubError, type Backend } from './github';

export const DEMO_PASSWORD = '12345678';

const PLAN: [string, Muscle, number, number][][] = [
  [
    ['Bench press', 'Chest', 135, 8],
    ['Overhead press', 'Shoulders', 65, 8],
    ['Triceps pushdown', 'Triceps', 50, 12],
  ],
  [
    ['Deadlift', 'Back', 225, 5],
    ['Barbell row', 'Back', 115, 8],
    ['Dumbbell curl', 'Biceps', 25, 12],
  ],
  [
    ['Back squat', 'Quads', 165, 6],
    ['Romanian deadlift', 'Hamstrings', 135, 8],
    ['Calf raise', 'Calves', 95, 15],
  ],
];

export async function demoBackend(): Promise<Backend> {
  const today = new Date();
  let journal = newJournal();
  for (const [name, muscle] of PLAN.flat()) journal = addExercise(journal, { id: name, name, muscle });
  for (let i = 0; i < 90; i++) {
    const date = addDays(today, -210 + Math.round(i * 2.33));
    date.setHours(18, 0);
    const entries: Entry[] = (PLAN[i % PLAN.length] ?? []).map(([name, , weight, reps], j) => ({
      id: `demo-${i}-${j}`,
      exerciseId: name,
      weight: Math.round((weight * (1 + i / 320) + ((i * 7 + j) % 3) * 2.5) / 2.5) * 2.5,
      unit: 'lb',
      reps: reps + (i % 4 === 0 ? 1 : 0),
      sets: j === 0 ? 4 : 3,
    }));
    journal = addLogs(journal, date.toISOString(), entries);
  }

  // A second, empty user to try logging in as.
  const kdf = { memoryKiB: 1024, iterations: 1, parallelism: 1 };
  const von = await createUser('default', 'von', DEMO_PASSWORD, journal, kdf);
  const guest = await createUser('guest', 'guest', DEMO_PASSWORD, newJournal(), kdf);
  const accounts = [von, guest].map(({ record: { id, username, publicKey } }) => ({ id, username, publicKey, superuser: id === 'default' }));
  let text = await encrypt({ githubToken: 'demo-token', accounts, journal }, von.session, [von.record, guest.record]);
  let version = 0;
  return {
    read: async () => ({ text, sha: String(version) }),
    write: async (_token, next, sha) => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      if (sha !== String(version)) throw new GitHubError(409, 'Conflict');
      text = next;
      version++;
    },
    create: async () => {
      throw new GitHubError(422, 'Exists');
    },
  };
}
