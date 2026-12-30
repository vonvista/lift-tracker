import { describe, expect, it } from 'vitest';
import { addExercise, addLogs, newJournal } from './data';
import { summarizeDay } from './share';
import { toRows } from './stats';

const log = (id: string, weight: number) => ({ id, exerciseId: 'bench', unit: 'kg' as const, sets: [{ weight, reps: 5 }] });

describe('summarizeDay', () => {
  it('totals one day and marks what beat the days before', () => {
    let journal = addExercise(newJournal(), { id: 'bench', name: 'Bench press', muscle: 'Chest' });
    journal = addLogs(journal, '2026-03-01T10:00:00.000Z', [log('a', 100)]);
    journal = addLogs(journal, '2026-03-08T10:00:00.000Z', [log('b', 110)]);
    const rows = toRows(journal, 'kg');

    expect(summarizeDay(rows, rows[1]!.day, 'kg', String)).toEqual({
      volume: 550,
      sets: 1,
      muscles: ['Chest'],
      lines: [{ name: 'Bench press', figures: '1 set · top 110 kg × 5', record: true }],
    });
    expect(summarizeDay(rows, rows[0]!.day, 'kg', String).lines[0]?.record).toBe(false);
  });
});
