import type { Contents, Entry, Unit } from '../lib/data';

/** A form's version of a log: numbers stay as typed until saving. */
export interface Draft {
  id: string;
  exerciseId: string;
  weight: string;
  unit: Unit;
  reps: string;
  sets: string;
}

export const newDraft = (unit: Unit): Draft => ({
  id: crypto.randomUUID(),
  exerciseId: '',
  weight: '',
  unit,
  reps: '',
  sets: '3',
});

export function toEntry(draft: Draft, contents: Contents): Entry {
  const exercise = contents.exercises.find((e) => e.id === draft.exerciseId);
  if (!exercise) throw new Error('Choose an exercise for every entry.');
  const { name } = exercise;
  const weight = Number(draft.weight);
  const reps = Number(draft.reps);
  const sets = Number(draft.sets);
  if (draft.weight === '' || !(weight >= 0 && weight <= 2000)) throw new Error(`Enter a weight for ${name} (0 for bodyweight).`);
  if (!Number.isInteger(reps) || reps < 1 || reps > 1000) throw new Error(`Enter the reps for ${name}.`);
  if (!Number.isInteger(sets) || sets < 1 || sets > 100) throw new Error(`Enter the sets for ${name}.`);
  return { id: draft.id, exerciseId: exercise.id, weight, unit: draft.unit, reps, sets };
}
