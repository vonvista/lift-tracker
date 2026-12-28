import { latestLog, type Contents, type Entry, type Log, type Unit } from '../lib/data';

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

export const fromLog = ({ weight, unit, reps, sets }: Log) => ({
  weight: String(weight),
  unit,
  reps: String(reps),
  sets: String(sets),
});

/**
 * Picks an exercise and fills in what was lifted last time. For one with no history, numbers
 * that were filled in for the previous choice are cleared, and typed ones are kept.
 */
export function chooseExercise(draft: Draft, exerciseId: string, contents: Contents): Draft {
  const last = latestLog(contents, exerciseId);
  if (last) return { ...draft, exerciseId, ...fromLog(last) };
  const previous = latestLog(contents, draft.exerciseId);
  const filled = previous && Object.entries(fromLog(previous)).every(([key, value]) => draft[key as keyof Draft] === value);
  return filled ? { ...draft, exerciseId, weight: '', reps: '', sets: '3' } : { ...draft, exerciseId };
}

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
