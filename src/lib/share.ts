import type { Muscle, Unit } from './data';
import { findRecord } from './pr';
import type { Row } from './stats';

export interface ShareLine {
  name: string;
  /** For example "4 sets · top 185 lb × 5". */
  figures: string;
  record: boolean;
}

export interface Summary {
  volume: number;
  sets: number;
  /** Every muscle group worked, in the order first trained. */
  muscles: Muscle[];
  lines: ShareLine[];
}

/** One day's workout in brief. A record is measured against the days before it. */
export function summarizeDay(rows: Row[], day: string, unit: Unit, format: (value: number) => string): Summary {
  // Exercises with only warm-ups have nothing to show.
  const today = rows.filter((r) => r.day === day && r.sets > 0);
  const lines = today.map((row) => {
    const history = rows.filter((r) => r.day < day && r.log.exerciseId === row.log.exerciseId).map((r) => r.log);
    const record = row.log.sets.some((set) => findRecord(history, [], set, row.log.unit) !== null);
    const weight = row.weight > 0 ? `${format(row.weight)} ${unit}` : 'bodyweight';
    return { name: row.name, figures: `${row.sets} ${row.sets === 1 ? 'set' : 'sets'} · top ${weight} × ${row.topReps}`, record };
  });
  return {
    volume: today.reduce((sum, r) => sum + r.volume, 0),
    sets: today.reduce((sum, r) => sum + r.sets, 0),
    muscles: [...new Set(today.flatMap((r) => r.muscles))],
    lines,
  };
}
