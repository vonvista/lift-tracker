import { DEFAULT_REST, latestLog, type Entry, type Journal, type Log, type Routine, type SetType, type Unit, type WorkSet } from '../lib/data';

/** A form's version of a set: numbers stay as typed until saving. */
export interface DraftSet {
  id: string;
  weight: string;
  reps: string;
  type: SetType | '';
  rpe: string;
  /** Ticked off during the workout. Not saved. */
  done: boolean;
}

export interface Draft {
  id: string;
  exerciseId: string;
  unit: Unit;
  /** Done as a superset with the draft above. */
  linked: boolean;
  /** Seconds, as a dropdown value. */
  rest: string;
  sets: DraftSet[];
}

export const RESTS = [0, 30, 60, 90, 120, 150, 180, 240, 300].map((s) => ({
  value: String(s),
  label: s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : 'No timer',
}));

export const DEFAULT_SETS = 3;

export const newSet = (from?: DraftSet): DraftSet => ({
  id: crypto.randomUUID(),
  weight: from?.weight ?? '',
  reps: from?.reps ?? '',
  type: from?.type ?? '',
  rpe: '',
  done: false,
});

const blankSets = (count: number) => Array.from({ length: count }, () => newSet());

export const newDraft = (unit: Unit, sets = DEFAULT_SETS): Draft => ({
  id: crypto.randomUUID(),
  exerciseId: '',
  unit,
  linked: false,
  rest: String(DEFAULT_REST),
  sets: blankSets(sets),
});

const toDraftSet = ({ weight, reps, type, rpe }: WorkSet): DraftSet => ({
  ...newSet(),
  weight: String(weight),
  reps: String(reps),
  type: type ?? '',
  rpe: rpe === undefined ? '' : String(rpe),
});

/** A saved log's numbers, to repeat it. How hard it felt is left for this time. */
export const fromLog = ({ unit, sets, rest = DEFAULT_REST }: Log) => ({
  unit,
  rest: String(rest),
  sets: sets.map((s) => ({ ...toDraftSet(s), rpe: '' })),
});

/** A saved log, to edit it. */
export const editDraft = (log: Log): Draft => ({
  id: log.id,
  exerciseId: log.exerciseId,
  unit: log.unit,
  linked: false,
  rest: String(log.rest ?? DEFAULT_REST),
  sets: log.sets.map(toDraftSet),
});

const sameNumbers = (sets: DraftSet[], log: Log) =>
  sets.length === log.sets.length &&
  log.sets.every((s, i) => sets[i]?.weight === String(s.weight) && sets[i]?.reps === String(s.reps));

/**
 * Picks an exercise and fills in what was lifted last time. For one with no history, numbers
 * that were filled in for the previous choice are cleared, and typed ones are kept.
 */
export function chooseExercise(draft: Draft, exerciseId: string, journal: Journal): Draft {
  const last = latestLog(journal, exerciseId);
  if (last) return { ...draft, exerciseId, ...fromLog(last) };
  const previous = latestLog(journal, draft.exerciseId);
  const filled = previous && sameNumbers(draft.sets, previous);
  return filled ? { ...draft, exerciseId, sets: blankSets(DEFAULT_SETS) } : { ...draft, exerciseId };
}

/**
 * Changes one set. Later sets of the same type that still match it follow along, so that
 * equal sets only need typing once.
 */
export function editSet(sets: DraftSet[], index: number, patch: Partial<DraftSet>): DraftSet[] {
  const old = sets[index];
  if (!old) return sets;
  return sets.map((set, i) => {
    if (i === index) return { ...set, ...patch };
    if (i < index || set.done || set.type !== old.type) return set;
    const next = { ...set };
    for (const key of ['weight', 'reps'] as const) {
      const value = patch[key];
      if (value !== undefined && set[key] === old[key]) next[key] = value;
    }
    return next;
  });
}

/** The drafts for a routine, each filled with what was lifted last time. */
export function fromRoutine(routine: Routine, journal: Journal): Draft[] {
  return routine.items.map(({ exerciseId, sets, linked }) => {
    const draft = chooseExercise(newDraft(journal.unit, sets), exerciseId, journal);
    const fitted = draft.sets.slice(0, sets);
    while (fitted.length < sets) fitted.push(newSet(fitted.at(-1)));
    return { ...draft, sets: fitted, linked: Boolean(linked) };
  });
}

export function toEntry(draft: Draft, journal: Journal): Entry {
  const exercise = journal.exercises.find((e) => e.id === draft.exerciseId);
  if (!exercise) throw new Error('Choose an exercise for every entry.');
  const { name } = exercise;
  if (draft.sets.length === 0) throw new Error(`Add a set for ${name}.`);
  const sets = draft.sets.map((set, i): WorkSet => {
    const at = `${name}, set ${i + 1}`;
    const weight = Number(set.weight);
    const reps = Number(set.reps);
    const rpe = Number(set.rpe);
    if (set.weight === '' || !(weight >= 0 && weight <= 2000)) throw new Error(`Enter a weight for ${at} (0 for bodyweight).`);
    if (!Number.isInteger(reps) || reps < 1 || reps > 1000) throw new Error(`Enter the reps for ${at}.`);
    if (set.rpe !== '' && !(rpe >= 1 && rpe <= 10)) throw new Error(`RPE for ${at} must be from 1 to 10.`);
    return { weight, reps, ...(set.type && { type: set.type }), ...(set.rpe !== '' && { rpe }) };
  });
  return { id: draft.id, exerciseId: exercise.id, unit: draft.unit, rest: Number(draft.rest), sets };
}

/** Entries of linked drafts get a shared superset id. */
export function withSupersets(entries: Entry[], drafts: Draft[]): Entry[] {
  let group = '';
  return entries.map((entry, i) => {
    const continues = i > 0 && drafts[i]?.linked;
    if (!continues) group = entry.id;
    return continues || drafts[i + 1]?.linked ? { ...entry, superset: group } : entry;
  });
}

/** For example "135 lb × 8 × 3, 155 lb × 5". Equal sets in a row are counted together. */
export function describeSets(sets: WorkSet[], unit: Unit, format: (weight: number) => string): string {
  const groups: { text: string; count: number }[] = [];
  for (const { weight, reps, type, rpe } of sets) {
    const notes = [type === 'warmup' ? 'warm-up' : type, rpe === undefined ? '' : `RPE ${rpe}`].filter(Boolean);
    const text = `${format(weight)} ${unit} × ${reps}${notes.length ? ` (${notes.join(', ')})` : ''}`;
    const last = groups.at(-1);
    if (last?.text === text) last.count++;
    else groups.push({ text, count: 1 });
  }
  return groups.map((g) => (g.count > 1 ? `${g.text} × ${g.count}` : g.text)).join(', ');
}
