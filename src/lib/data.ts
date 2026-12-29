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

/** One person's log. Each profile has its own exercises. */
export interface Profile {
  id: string;
  name: string;
  unit: Unit;
  exercises: Exercise[];
  logs: Log[];
}

export interface Contents {
  githubToken: string;
  profiles: Profile[];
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

/** Fixed, so that data from before profiles gets the same id every time it is read. */
const FIRST_ID = 'default';
const FIRST_NAME = 'Von';

export const newProfile = (id: string, name: string): Profile => ({ id, name, unit: 'lb', exercises: [], logs: [] });

export const emptyContents = (githubToken: string): Contents => ({
  githubToken,
  profiles: [newProfile(FIRST_ID, FIRST_NAME)],
});

/** The file's contents from before profiles existed. */
type Unprofiled = { githubToken: string } & Pick<Profile, 'unit' | 'exercises' | 'logs'>;

/** Moves data saved before profiles existed into the first one. */
export function upgrade(stored: Contents | Unprofiled): Contents {
  if ('profiles' in stored) return stored;
  const { githubToken, ...data } = stored;
  return { githubToken, profiles: [{ id: FIRST_ID, name: FIRST_NAME, ...data }] };
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function checkName(profile: Profile, exercise: Exercise) {
  if (!exercise.name.trim()) throw new Error('The exercise needs a name.');
  if (profile.exercises.some((e) => e.id !== exercise.id && sameName(e.name, exercise.name))) {
    throw new Error(`You already have an exercise called ${exercise.name.trim()}.`);
  }
}

/** An exercise already saved (same id) is skipped, so trying a save again is harmless. */
export function addExercise(profile: Profile, exercise: Exercise): Profile {
  if (profile.exercises.some((e) => e.id === exercise.id)) return profile;
  checkName(profile, exercise);
  return { ...profile, exercises: [...profile.exercises, { ...exercise, name: exercise.name.trim() }] };
}

export function updateExercise(profile: Profile, exercise: Exercise): Profile {
  if (!profile.exercises.some((e) => e.id === exercise.id)) throw new Error('That exercise was deleted somewhere else.');
  checkName(profile, exercise);
  const next = { ...exercise, name: exercise.name.trim() };
  return { ...profile, exercises: profile.exercises.map((e) => (e.id === next.id ? next : e)) };
}

/** Takes the exercise's logs with it. */
export const removeExercise = (profile: Profile, id: string): Profile => ({
  ...profile,
  exercises: profile.exercises.filter((e) => e.id !== id),
  logs: profile.logs.filter((l) => l.exerciseId !== id),
});

function toLog(profile: Profile, entry: Entry, performedAt: string): Log {
  const { id, exerciseId, weight, unit, reps, sets } = entry;
  if (!profile.exercises.some((e) => e.id === exerciseId)) throw new Error('That exercise no longer exists.');
  return { id, exerciseId, performedAt, weight, unit, reps, sets };
}

/** Entries already saved (same id) are skipped, so trying a save again cannot duplicate them. */
export function addLogs(profile: Profile, performedAt: string, entries: Entry[]): Profile {
  const saved = new Set(profile.logs.map((l) => l.id));
  const added = entries.filter((e) => !saved.has(e.id)).map((e) => toLog(profile, e, performedAt));
  return { ...profile, logs: [...profile.logs, ...added] };
}

export function updateLog(profile: Profile, performedAt: string, entry: Entry): Profile {
  if (!profile.logs.some((l) => l.id === entry.id)) throw new Error('That log was deleted somewhere else.');
  const log = toLog(profile, entry, performedAt);
  return { ...profile, logs: profile.logs.map((l) => (l.id === log.id ? log : l)) };
}

/** The most recent log of an exercise. Of several at the same time, the one entered last. */
export const latestLog = (profile: Profile, exerciseId: string, exceptId?: string): Log | undefined =>
  profile.logs
    .filter((l) => l.exerciseId === exerciseId && l.id !== exceptId)
    .sort((a, b) => a.performedAt.localeCompare(b.performedAt))
    .at(-1);

export const removeLog = (profile: Profile, id: string): Profile => ({
  ...profile,
  logs: profile.logs.filter((l) => l.id !== id),
});

function checkProfileName(contents: Contents, id: string, name: string) {
  if (!name.trim()) throw new Error('The profile needs a name.');
  if (contents.profiles.some((p) => p.id !== id && sameName(p.name, name))) {
    throw new Error(`There is already a profile called ${name.trim()}.`);
  }
}

/** A profile already saved (same id) is skipped, so trying a save again is harmless. */
export function addProfile(contents: Contents, id: string, name: string): Contents {
  if (contents.profiles.some((p) => p.id === id)) return contents;
  checkProfileName(contents, id, name);
  return { ...contents, profiles: [...contents.profiles, newProfile(id, name.trim())] };
}

/** Applies a change to one profile. */
export function inProfile(contents: Contents, id: string, change: (profile: Profile) => Profile): Contents {
  if (!contents.profiles.some((p) => p.id === id)) throw new Error('That profile was deleted somewhere else.');
  return { ...contents, profiles: contents.profiles.map((p) => (p.id === id ? change(p) : p)) };
}

export function renameProfile(contents: Contents, id: string, name: string): Contents {
  checkProfileName(contents, id, name);
  return inProfile(contents, id, (p) => ({ ...p, name: name.trim() }));
}

/** Takes the profile's exercises and logs with it. */
export function removeProfile(contents: Contents, id: string): Contents {
  const profiles = contents.profiles.filter((p) => p.id !== id);
  if (profiles.length === 0) throw new Error('You need at least one profile.');
  return { ...contents, profiles };
}
