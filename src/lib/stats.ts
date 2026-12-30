import { addDays, dayKey, fromDayKey, startOfWeek } from './dates';
import { musclesOf, type Journal, type Log, type Muscle, type Unit } from './data';

const KG_PER_LB = 0.45359237;

export function convert(weight: number, from: Unit, to: Unit): number {
  if (from === to) return weight;
  return from === 'lb' ? weight * KG_PER_LB : weight / KG_PER_LB;
}

/** Estimated one-rep max (Epley). */
export const oneRepMax = (weight: number, reps: number) => (reps <= 1 ? weight : weight * (1 + reps / 30));

/** A log with its exercise, converted to the display unit. */
export interface Row {
  log: Log;
  name: string;
  muscle: Muscle;
  /** `muscle` and any others the exercise works. */
  muscles: Muscle[];
  day: string;
  weight: number;
  volume: number;
  e1rm: number;
}

export function toRows(journal: Journal, unit: Unit): Row[] {
  const exercises = new Map(journal.exercises.map((e) => [e.id, e]));
  return journal.logs
    .flatMap((log) => {
      const exercise = exercises.get(log.exerciseId);
      if (!exercise) return [];
      const weight = convert(log.weight, log.unit, unit);
      return [
        {
          log,
          name: exercise.name,
          muscle: exercise.muscle,
          muscles: musclesOf(exercise),
          day: dayKey(new Date(log.performedAt)),
          weight,
          volume: weight * log.reps * log.sets,
          e1rm: oneRepMax(weight, log.reps),
        },
      ];
    })
    .sort((a, b) => a.log.performedAt.localeCompare(b.log.performedAt));
}

export function summarize(rows: Row[]) {
  return {
    workouts: new Set(rows.map((r) => r.day)).size,
    sets: rows.reduce((sum, r) => sum + r.log.sets, 0),
    reps: rows.reduce((sum, r) => sum + r.log.reps * r.log.sets, 0),
    volume: rows.reduce((sum, r) => sum + r.volume, 0),
  };
}

export function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(key(item));
    if (group) group.push(item);
    else groups.set(key(item), [item]);
  }
  return groups;
}

/** Best figures for each training day, oldest first. */
export function byDay(rows: Row[]) {
  return [...groupBy(rows, (r) => r.day)]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, group]) => ({
      day,
      weight: Math.max(...group.map((r) => r.weight)),
      e1rm: Math.max(...group.map((r) => r.e1rm)),
      ...summarize(group),
    }));
}

export type Period = 'week' | 'month';

const periodStart = (date: Date, period: Period) =>
  period === 'week' ? startOfWeek(date) : new Date(date.getFullYear(), date.getMonth(), 1);

/** Totals for every week or month from `from` to `to`, including the empty ones. */
export function byPeriod(rows: Row[], period: Period, from: Date, to: Date) {
  const groups = groupBy(rows, (r) => dayKey(periodStart(fromDayKey(r.day), period)));
  const out = [];
  for (let start = periodStart(from, period); start <= to; ) {
    const key = dayKey(start);
    out.push({ start: key, ...summarize(groups.get(key) ?? []) });
    start = period === 'week' ? addDays(start, 7) : new Date(start.getFullYear(), start.getMonth() + 1, 1);
  }
  return out;
}

/** A compound exercise counts in full for each muscle group it works. */
export function byMuscle(rows: Row[]) {
  const worked = rows.flatMap((row) => row.muscles.map((muscle) => ({ muscle, row })));
  return [...groupBy(worked, (w) => w.muscle)]
    .map(([muscle, group]) => ({ muscle: muscle as Muscle, ...summarize(group.map((w) => w.row)) }))
    .sort((a, b) => b.sets - a.sets || b.volume - a.volume);
}

/** Personal records per exercise. Ties keep the earliest date. */
export function records(rows: Row[]) {
  return [...groupBy(rows, (r) => r.log.exerciseId)]
    .flatMap(([exerciseId, group]) => {
      const [first] = group;
      if (!first) return [];
      const heaviest = group.reduce((best, r) => (r.weight > best.weight ? r : best), first);
      const strongest = group.reduce((best, r) => (r.e1rm > best.e1rm ? r : best), first);
      return [{ exerciseId, name: first.name, muscle: first.muscle, muscles: first.muscles, heaviest, strongest }];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
