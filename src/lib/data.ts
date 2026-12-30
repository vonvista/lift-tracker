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

/** Every muscle group an exercise works, the main one first. */
export const musclesOf = ({ muscle, secondary = [] }: Pick<Exercise, 'muscle' | 'secondary'>): Muscle[] => [muscle, ...secondary];

export const MUSCLE_OPTIONS = MUSCLES.map((m) => ({ value: m, label: m }));

export interface Exercise {
  id: string;
  name: string;
  /** The main muscle group. */
  muscle: Muscle;
  /** The other muscle groups a compound exercise works. Absent for an isolation exercise. */
  secondary?: Muscle[];
}

export const DEFAULT_REST = 90;

export type SetType = 'warmup' | 'drop' | 'failure';

export interface WorkSet {
  weight: number;
  reps: number;
  /** Absent for a normal set. */
  type?: SetType;
  /** How hard it felt, from 1 to 10. */
  rpe?: number;
}

export interface Log {
  id: string;
  exerciseId: string;
  /** ISO timestamp; shown as a date. */
  performedAt: string;
  unit: Unit;
  sets: WorkSet[];
  /** Seconds of rest after each set. Absent means `DEFAULT_REST`, 0 means no timer. */
  rest?: number;
  /** Shared by the logs done as one superset. */
  superset?: string;
}

/** How logs were saved before each set was recorded: the same numbers for every set. */
type FlatLog = Omit<Log, 'sets'> & { weight: number; reps: number; sets: number };

export function upgradeLog(log: Log | FlatLog): Log {
  if (Array.isArray(log.sets)) return log as Log;
  const { weight, reps, sets, ...rest } = log as FlatLog;
  return { ...rest, sets: Array.from({ length: sets }, () => ({ weight, reps })) };
}

export interface RoutineItem {
  exerciseId: string;
  sets: number;
  /** Done as a superset with the item above. */
  linked?: boolean;
}

export interface Routine {
  id: string;
  name: string;
  items: RoutineItem[];
}

/** One user's log. Only their password opens it. */
export interface Journal {
  unit: Unit;
  exercises: Exercise[];
  logs: Log[];
  routines: Routine[];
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
export type Entry = Omit<Log, 'performedAt'>;

/** Fills in what data saved by an older version lacks. */
export const upgradeJournal = (journal: Journal): Journal => ({
  ...journal,
  routines: journal.routines ?? [],
  logs: journal.logs.map(upgradeLog),
});

export const newJournal = (): Journal => ({ unit: 'lb', exercises: [], logs: [], routines: [] });

/** The first user's id. */
export const FIRST_ID = 'default';

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function checkName(journal: Journal, exercise: Exercise) {
  if (!exercise.name.trim()) throw new Error('The exercise needs a name.');
  if (journal.exercises.some((e) => e.id !== exercise.id && sameName(e.name, exercise.name))) {
    throw new Error(`You already have an exercise called ${exercise.name.trim()}.`);
  }
}

/** Trims the name, and keeps only other muscle groups in `secondary`. */
function tidy({ secondary, ...exercise }: Exercise): Exercise {
  const others = [...new Set(secondary)].filter((m) => m !== exercise.muscle);
  return { ...exercise, name: exercise.name.trim(), ...(others.length && { secondary: others }) };
}

/** An exercise already saved (same id) is skipped, so trying a save again is harmless. */
export function addExercise(journal: Journal, exercise: Exercise): Journal {
  if (journal.exercises.some((e) => e.id === exercise.id)) return journal;
  checkName(journal, exercise);
  return { ...journal, exercises: [...journal.exercises, tidy(exercise)] };
}

export function updateExercise(journal: Journal, exercise: Exercise): Journal {
  if (!journal.exercises.some((e) => e.id === exercise.id)) throw new Error('That exercise was deleted somewhere else.');
  checkName(journal, exercise);
  const next = tidy(exercise);
  return { ...journal, exercises: journal.exercises.map((e) => (e.id === next.id ? next : e)) };
}

/** Takes the exercise's logs with it, and takes it out of routines. */
export const removeExercise = (journal: Journal, id: string): Journal => ({
  ...journal,
  exercises: journal.exercises.filter((e) => e.id !== id),
  logs: journal.logs.filter((l) => l.exerciseId !== id),
  routines: journal.routines
    .map((r) => ({ ...r, items: r.items.filter((i) => i.exerciseId !== id) }))
    .filter((r) => r.items.length > 0),
});

/** Adds a routine, or replaces the one with the same id. */
export function saveRoutine(journal: Journal, routine: Routine): Journal {
  const name = routine.name.trim();
  if (!name) throw new Error('The routine needs a name.');
  if (journal.routines.some((r) => r.id !== routine.id && sameName(r.name, name))) {
    throw new Error(`You already have a routine called ${name}.`);
  }
  if (routine.items.length === 0) throw new Error('Add at least one exercise.');
  for (const { exerciseId, sets } of routine.items) {
    if (!journal.exercises.some((e) => e.id === exerciseId)) throw new Error('Choose an exercise for every row.');
    if (!Number.isInteger(sets) || sets < 1 || sets > 20) throw new Error('Each exercise needs 1 to 20 sets.');
  }
  const next = { ...routine, name };
  const known = journal.routines.some((r) => r.id === routine.id);
  return {
    ...journal,
    routines: known ? journal.routines.map((r) => (r.id === next.id ? next : r)) : [...journal.routines, next],
  };
}

export const removeRoutine = (journal: Journal, id: string): Journal => ({
  ...journal,
  routines: journal.routines.filter((r) => r.id !== id),
});

function toLog(journal: Journal, entry: Entry, performedAt: string): Log {
  const { id, exerciseId, unit, sets, rest, superset } = entry;
  if (!journal.exercises.some((e) => e.id === exerciseId)) throw new Error('That exercise no longer exists.');
  return { id, exerciseId, performedAt, unit, sets, ...(rest !== undefined && { rest }), ...(superset && { superset }) };
}

/** Entries already saved (same id) are skipped, so trying a save again cannot duplicate them. */
export function addLogs(journal: Journal, performedAt: string, entries: Entry[]): Journal {
  const saved = new Set(journal.logs.map((l) => l.id));
  const added = entries.filter((e) => !saved.has(e.id)).map((e) => toLog(journal, e, performedAt));
  return { ...journal, logs: [...journal.logs, ...added] };
}

export function updateLog(journal: Journal, performedAt: string, entry: Entry): Journal {
  const old = journal.logs.find((l) => l.id === entry.id);
  if (!old) throw new Error('That log was deleted somewhere else.');
  // Editing a log's numbers leaves it in its superset.
  const log = toLog(journal, { superset: old.superset, ...entry }, performedAt);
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
