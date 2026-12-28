import { describe, expect, it } from 'vitest';
import { addExercise, addLogs, emptyContents, removeExercise, updateExercise, updateLog, removeLog, type Entry } from './data';
import { byMuscle, byPeriod, convert, oneRepMax, records, summarize, toRows } from './stats';

const bench: Entry = { id: 'a', exerciseId: 'bench', weight: 100, unit: 'kg', reps: 5, sets: 3 };
const at = '2026-03-04T10:00:00.000Z';
const base = addExercise(emptyContents('t'), { id: 'bench', name: 'Bench press', muscle: 'Chest' });

describe('exercises', () => {
  it('keeps names unique and tolerates a retried save', () => {
    const again = { id: 'bench', name: 'Bench press', muscle: 'Chest' } as const;
    expect(addExercise(base, again).exercises).toHaveLength(1);
    expect(() => addExercise(base, { ...again, id: 'other', name: ' bench PRESS ' })).toThrow('already have');
    expect(updateExercise(base, { ...again, name: 'Incline press' }).exercises[0]?.name).toBe('Incline press');
  });

  it('removes an exercise together with its logs', () => {
    const removed = removeExercise(addLogs(base, at, [bench]), 'bench');
    expect(removed).toMatchObject({ exercises: [], logs: [] });
    expect(() => addLogs(removed, at, [bench])).toThrow('no longer exists');
  });
});

describe('logs', () => {
  it('does not duplicate a retried save, and keeps the exercise when its logs go', () => {
    const one = addLogs(base, at, [bench]);
    expect(addLogs(one, at, [bench]).logs).toHaveLength(1);
    expect(updateLog(one, at, { ...bench, reps: 8 }).logs[0]?.reps).toBe(8);
    expect(removeLog(one, 'a').exercises).toHaveLength(1);
    expect(() => updateLog(removeLog(one, 'a'), at, bench)).toThrow();
  });
});

describe('stats', () => {
  const contents = addLogs(base, at, [
    bench,
    { ...bench, id: 'b', weight: 225, unit: 'lb', reps: 1, sets: 1 },
  ]);
  const rows = toRows(contents, 'kg');

  it('converts units', () => {
    expect(convert(225, 'lb', 'kg')).toBeCloseTo(102.06, 2);
    expect(convert(convert(60, 'kg', 'lb'), 'lb', 'kg')).toBeCloseTo(60);
  });

  it('totals volume and finds records', () => {
    expect(summarize(rows)).toMatchObject({ workouts: 1, sets: 4, reps: 16 });
    expect(summarize(rows).volume).toBeCloseTo(1500 + 102.06, 1);
    expect(oneRepMax(100, 5)).toBeCloseTo(116.67, 2);
    expect(records(rows)[0]?.heaviest.log.id).toBe('b');
    expect(records(rows)[0]?.strongest.log.id).toBe('a');
    expect(byMuscle(rows)).toMatchObject([{ muscle: 'Chest', sets: 4 }]);
  });

  it('includes empty weeks', () => {
    const weeks = byPeriod(rows, 'week', new Date(2026, 1, 18), new Date(2026, 2, 4));
    expect(weeks.map((w) => w.sets)).toEqual([0, 0, 4]);
  });
});
