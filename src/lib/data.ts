export const MUSCLES = [
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Forearms',
  'Core',
  'Glutes',
  'Quads',
  'Hamstrings',
  'Calves',
  'Full body',
] as const;

export type Muscle = (typeof MUSCLES)[number];
export type Unit = 'kg' | 'lb';

export const MUSCLE_OPTIONS = MUSCLES.map((m) => ({ value: m, label: m }));

export interface Exercise {
  id: string;
  name: string;
  muscle: Muscle;
}

export interface Log {
  id: string;
  exerciseId: string;
  /** ISO timestamp; shown as a date. */
  performedAt: string;
  weight: number;
  unit: Unit;
  reps: number;
  sets: number;
}

export interface Contents {
  githubToken: string;
  unit: Unit;
  exercises: Exercise[];
  logs: Log[];
}

/** A log as entered in a form. `id` is fixed before saving. */
export interface Entry {
  id: string;
  exerciseId: string;
  weight: number;
  unit: Unit;
  reps: number;
  sets: number;
}

export const emptyContents = (githubToken: string): Contents => ({
  githubToken,
  unit: 'lb',
  exercises: [],
  logs: [],
});

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function checkName(contents: Contents, exercise: Exercise) {
  if (!exercise.name.trim()) throw new Error('The exercise needs a name.');
  if (contents.exercises.some((e) => e.id !== exercise.id && sameName(e.name, exercise.name))) {
    throw new Error(`You already have an exercise called ${exercise.name.trim()}.`);
  }
}

/** An exercise already saved (same id) is skipped, so trying a save again is harmless. */
export function addExercise(contents: Contents, exercise: Exercise): Contents {
  if (contents.exercises.some((e) => e.id === exercise.id)) return contents;
  checkName(contents, exercise);
  return { ...contents, exercises: [...contents.exercises, { ...exercise, name: exercise.name.trim() }] };
}

export function updateExercise(contents: Contents, exercise: Exercise): Contents {
  if (!contents.exercises.some((e) => e.id === exercise.id)) throw new Error('That exercise was deleted somewhere else.');
  checkName(contents, exercise);
  const next = { ...exercise, name: exercise.name.trim() };
  return { ...contents, exercises: contents.exercises.map((e) => (e.id === next.id ? next : e)) };
}

/** Takes the exercise's logs with it. */
export const removeExercise = (contents: Contents, id: string): Contents => ({
  ...contents,
  exercises: contents.exercises.filter((e) => e.id !== id),
  logs: contents.logs.filter((l) => l.exerciseId !== id),
});

function toLog(contents: Contents, entry: Entry, performedAt: string): Log {
  const { id, exerciseId, weight, unit, reps, sets } = entry;
  if (!contents.exercises.some((e) => e.id === exerciseId)) throw new Error('That exercise no longer exists.');
  return { id, exerciseId, performedAt, weight, unit, reps, sets };
}

/** Entries already saved (same id) are skipped, so trying a save again cannot duplicate them. */
export function addLogs(contents: Contents, performedAt: string, entries: Entry[]): Contents {
  const saved = new Set(contents.logs.map((l) => l.id));
  const added = entries.filter((e) => !saved.has(e.id)).map((e) => toLog(contents, e, performedAt));
  return { ...contents, logs: [...contents.logs, ...added] };
}

export function updateLog(contents: Contents, performedAt: string, entry: Entry): Contents {
  if (!contents.logs.some((l) => l.id === entry.id)) throw new Error('That log was deleted somewhere else.');
  const log = toLog(contents, entry, performedAt);
  return { ...contents, logs: contents.logs.map((l) => (l.id === log.id ? log : l)) };
}

/** The most recent log of an exercise. Of several at the same time, the one entered last. */
export const latestLog = (contents: Contents, exerciseId: string, exceptId?: string): Log | undefined =>
  contents.logs
    .filter((l) => l.exerciseId === exerciseId && l.id !== exceptId)
    .sort((a, b) => a.performedAt.localeCompare(b.performedAt))
    .at(-1);

export const removeLog = (contents: Contents, id: string): Contents => ({
  ...contents,
  logs: contents.logs.filter((l) => l.id !== id),
});
