import type { Log, Unit, WorkSet } from './data';
import { convert, oneRepMax } from './stats';

export type RecordKind = 'weight' | 'e1rm';

/** Allows for rounding between kg and lb. */
const MARGIN = 0.05;

/**
 * Whether `set` beats everything done before with an exercise: `history` is its saved logs and
 * `earlier` the sets already done today. A first time is not a record, and warm-ups never are.
 */
export function findRecord(history: Log[], earlier: WorkSet[], set: WorkSet, unit: Unit): RecordKind | null {
  if (set.type === 'warmup' || set.weight <= 0) return null;
  const past = history.flatMap((log) =>
    log.sets.filter((s) => s.type !== 'warmup').map((s) => ({ weight: convert(s.weight, log.unit, unit), reps: s.reps })),
  );
  if (past.length === 0) return null;
  const before = [...past, ...earlier.filter((s) => s.type !== 'warmup')];
  if (set.weight > Math.max(...before.map((s) => s.weight)) + MARGIN) return 'weight';
  if (oneRepMax(set.weight, set.reps) > Math.max(...before.map((s) => oneRepMax(s.weight, s.reps))) + MARGIN) return 'e1rm';
  return null;
}
