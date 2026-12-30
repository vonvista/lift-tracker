/** Made-up data held in memory, for development only (`?demo`). */
import { createUser, encryptAccounts } from './crypto';
import { addExercise, addLogs, newJournal, saveRoutine, type Entry, type Muscle } from './data';
import { addDays } from './dates';
import type { Backend } from './github';
import { memoryBackend } from './memory';
import { ACCOUNTS } from './paths';
import { save } from './store';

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
      unit: 'lb',
      sets: Array.from({ length: j === 0 ? 4 : 3 }, () => ({
        weight: Math.round((weight * (1 + i / 320) + ((i * 7 + j) % 3) * 2.5) / 2.5) * 2.5,
        reps: reps + (i % 4 === 0 ? 1 : 0),
      })),
    }));
    journal = addLogs(journal, date.toISOString(), entries);
  }

  journal = saveRoutine(journal, {
    id: 'push',
    name: 'Push day',
    items: [
      { exerciseId: 'Bench press', sets: 4 },
      { exerciseId: 'Overhead press', sets: 3 },
      { exerciseId: 'Triceps pushdown', sets: 3, linked: true },
    ],
  });

  // A second, empty user to try logging in as.
  const kdf = { memoryKiB: 1024, iterations: 1, parallelism: 1 };
  const von = await createUser('default', 'von', DEMO_PASSWORD, kdf);
  const guest = await createUser('guest', 'guest', DEMO_PASSWORD, kdf);
  const accounts = [von, guest].map(({ record: { id, username, publicKey } }) => ({ id, username, publicKey, superuser: id === 'default' }));
  const file = await encryptAccounts({ githubToken: 'demo-token', accounts }, [von.record, guest.record]);
  const { backend } = memoryBackend({ [ACCOUNTS]: file });
  await save(backend, von.session, 'demo-token', (c) => ({ ...c, journal }));

  return {
    ...backend,
    // Slow enough to see the saving state.
    commit: async (...args) => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await backend.commit(...args);
    },
  };
}
