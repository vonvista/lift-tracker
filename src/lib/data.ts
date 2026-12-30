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

/** One user's log. Only their password opens it. */
export interface Journal {
  unit: Unit;
  exercises: Exercise[];
  logs: Log[];
}

export interface Account {
  id: string;
  username: string;
  /** Can remove users and replace the GitHub token. */
  superuser: boolean;
  publicKey: string;
}

/** What every user can read. */
export interface Shared {
  githubToken: string;
  accounts: Account[];
}

/** What a logged-in user sees. */
export interface Contents extends Shared {
  journal: Journal;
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

export const newJournal = (): Journal => ({ unit: 'lb', exercises: [], logs: [] });

/** One person's data in the old format, where a single password opened everyone's. */
export interface LegacyProfile extends Journal {
  id: string;
  name: string;
}

export interface LegacyContents {
  githubToken: string;
  profiles: LegacyProfile[];
}

/** The id of the first journal, which becomes the superuser. */
export const FIRST_ID = 'default';

/** The old format from before profiles existed. */
type Unprofiled = { githubToken: string } & Journal;

export function upgradeLegacy(stored: LegacyContents | Unprofiled): LegacyContents {
  if ('profiles' in stored) return stored;
  const { githubToken, ...data } = stored;
  return { githubToken, profiles: [{ id: FIRST_ID, name: 'Von', ...data }] };
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function checkName(journal: Journal, exercise: Exercise) {
  if (!exercise.name.trim()) throw new Error('The exercise needs a name.');
  if (journal.exercises.some((e) => e.id !== exercise.id && sameName(e.name, exercise.name))) {
    throw new Error(`You already have an exercise called ${exercise.name.trim()}.`);
  }
}

/** An exercise already saved (same id) is skipped, so trying a save again is harmless. */
export function addExercise(journal: Journal, exercise: Exercise): Journal {
  if (journal.exercises.some((e) => e.id === exercise.id)) return journal;
  checkName(journal, exercise);
  return { ...journal, exercises: [...journal.exercises, { ...exercise, name: exercise.name.trim() }] };
}

export function updateExercise(journal: Journal, exercise: Exercise): Journal {
  if (!journal.exercises.some((e) => e.id === exercise.id)) throw new Error('That exercise was deleted somewhere else.');
  checkName(journal, exercise);
  const next = { ...exercise, name: exercise.name.trim() };
  return { ...journal, exercises: journal.exercises.map((e) => (e.id === next.id ? next : e)) };
}

/** Takes the exercise's logs with it. */
export const removeExercise = (journal: Journal, id: string): Journal => ({
  ...journal,
  exercises: journal.exercises.filter((e) => e.id !== id),
  logs: journal.logs.filter((l) => l.exerciseId !== id),
});

function toLog(journal: Journal, entry: Entry, performedAt: string): Log {
  const { id, exerciseId, weight, unit, reps, sets } = entry;
  if (!journal.exercises.some((e) => e.id === exerciseId)) throw new Error('That exercise no longer exists.');
  return { id, exerciseId, performedAt, weight, unit, reps, sets };
}

/** Entries already saved (same id) are skipped, so trying a save again cannot duplicate them. */
export function addLogs(journal: Journal, performedAt: string, entries: Entry[]): Journal {
  const saved = new Set(journal.logs.map((l) => l.id));
  const added = entries.filter((e) => !saved.has(e.id)).map((e) => toLog(journal, e, performedAt));
  return { ...journal, logs: [...journal.logs, ...added] };
}

export function updateLog(journal: Journal, performedAt: string, entry: Entry): Journal {
  if (!journal.logs.some((l) => l.id === entry.id)) throw new Error('That log was deleted somewhere else.');
  const log = toLog(journal, entry, performedAt);
  return { ...journal, logs: journal.logs.map((l) => (l.id === log.id ? log : l)) };
}

/** The most recent log of an exercise. Of several at the same time, the one entered last. */
export const latestLog = (journal: Journal, exerciseId: string, exceptId?: string): Log | undefined =>
  journal.logs
    .filter((l) => l.exerciseId === exerciseId && l.id !== exceptId)
    .sort((a, b) => a.performedAt.localeCompare(b.performedAt))
    .at(-1);

export const removeLog = (journal: Journal, id: string): Journal => ({
  ...journal,
  logs: journal.logs.filter((l) => l.id !== id),
});

export const findAccount = <T extends { username: string }>(accounts: T[], username: string): T | undefined =>
  accounts.find((a) => sameName(a.username, username));

/** An account already saved (same id) is skipped, so trying a save again is harmless. */
export function addAccount<T extends Shared>(shared: T, account: Account): T {
  if (shared.accounts.some((a) => a.id === account.id)) return shared;
  const username = account.username.trim();
  if (!username) throw new Error('The user needs a username.');
  if (findAccount(shared.accounts, username)) throw new Error(`There is already a user called ${username}.`);
  return { ...shared, accounts: [...shared.accounts, { ...account, username }] };
}

function checkSuperuser(shared: Shared, actingId: string) {
  if (!shared.accounts.some((a) => a.id === actingId && a.superuser)) throw new Error('Only a superuser can manage users.');
}

/** `addAccount` on behalf of a logged-in user. */
export function addUser<T extends Shared>(shared: T, account: Account, actingId: string): T {
  checkSuperuser(shared, actingId);
  return addAccount(shared, account);
}

export function removeAccount<T extends Shared>(shared: T, id: string, actingId: string): T {
  checkSuperuser(shared, actingId);
  if (id === actingId) throw new Error('You cannot remove yourself.');
  return { ...shared, accounts: shared.accounts.filter((a) => a.id !== id) };
}
