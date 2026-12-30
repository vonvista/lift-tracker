import { describe, expect, it } from 'vitest';
import { addExercise, addLogs, newJournal, removeExercise, updateExercise, updateLog, removeLog, addAccount, removeAccount, saveRoutine, upgradeLog, type Entry } from './data';
import { byMuscle, byPeriod, convert, oneRepMax, records, summarize, toRows } from './stats';

const sets = (count: number, weight: number, reps: number) => Array.from({ length: count }, () => ({ weight, reps }));
const bench: Entry = { id: 'a', exerciseId: 'bench', unit: 'kg', sets: sets(3, 100, 5) };
const at = '2026-03-04T10:00:00.000Z';
const base = addExercise(newJournal(), { id: 'bench', name: 'Bench press', muscle: 'Chest' });

describe('exercises', () => {
  it('keeps names unique and tolerates a retried save', () => {
    const again = { id: 'bench', name: 'Bench press', muscle: 'Chest' } as const;
    expect(addExercise(base, again).exercises).toHaveLength(1);
    expect(() => addExercise(base, { ...again, id: 'other', name: ' bench PRESS ' })).toThrow('already have');
    expect(updateExercise(base, { ...again, name: 'Incline press' }).exercises[0]?.name).toBe('Incline press');
  });

  it('keeps other muscle groups only for compound exercises', () => {
    const squat = { id: 'squat', name: 'Squat', muscle: 'Quads' } as const;
    const added = addExercise(base, { ...squat, secondary: ['Glutes', 'Quads', 'Glutes'] });
    expect(added.exercises[1]?.secondary).toEqual(['Glutes']);
    expect(updateExercise(added, squat).exercises[1]).not.toHaveProperty('secondary');

    const rows = toRows(addLogs(added, at, [{ ...bench, id: 's', exerciseId: 'squat' }]), 'kg');
    expect(byMuscle(rows).map((m) => [m.muscle, m.sets])).toEqual([['Quads', 3], ['Glutes', 3]]);
    expect(summarize(rows).sets).toBe(3);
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
    expect(updateLog(one, at, { ...bench, sets: sets(1, 100, 8) }).logs[0]?.sets).toEqual(sets(1, 100, 8));
    expect(removeLog(one, 'a').exercises).toHaveLength(1);
    expect(() => updateLog(removeLog(one, 'a'), at, bench)).toThrow();
  });
});

describe('stats', () => {
  const contents = addLogs(base, at, [
    bench,
    { ...bench, id: 'b', unit: 'lb', sets: sets(1, 225, 1) },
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

describe('sets and routines', () => {
  it('leaves warm-ups out of the figures', () => {
    const warm = { ...bench, sets: [{ weight: 140, reps: 3, type: 'warmup' as const }, ...sets(2, 100, 5)] };
    const [row] = toRows(addLogs(base, at, [warm]), 'kg');
    expect(row).toMatchObject({ weight: 100, sets: 2, reps: 10, volume: 1000 });
    expect(records(toRows(addLogs(base, at, [{ ...bench, sets: [warm.sets[0]!] }]), 'kg'))).toEqual([]);
  });

  it('reads logs saved before each set was recorded', () => {
    const flat = { id: 'f', exerciseId: 'bench', performedAt: at, unit: 'kg', weight: 60, reps: 8, sets: 2 } as const;
    expect(upgradeLog({ ...flat }).sets).toEqual(sets(2, 60, 8));
    expect(upgradeLog(upgradeLog({ ...flat }))).not.toHaveProperty('weight');
  });

  it('keeps routines in step with exercises, and supersets through an edit', () => {
    const routine = { id: 'r', name: ' Push ', items: [{ exerciseId: 'bench', sets: 3 }] };
    const saved = saveRoutine(base, routine);
    expect(saved.routines).toMatchObject([{ name: 'Push' }]);
    expect(() => saveRoutine(saved, { ...routine, id: 'other' })).toThrow('already have');
    expect(removeExercise(saved, 'bench').routines).toEqual([]);

    const linked = addLogs(base, at, [{ ...bench, superset: 'a' }]);
    expect(updateLog(linked, at, bench).logs[0]?.superset).toBe('a');
  });
});

describe('users', () => {
  const account = (id: string, username: string, superuser = false) => ({ id, username, superuser, publicKey: id });
  const two = addAccount(addAccount({ githubToken: 't', accounts: [] }, account('1', 'von', true)), account('2', 'sam'));

  it('keeps usernames unique and tolerates a retried save', () => {
    expect(addAccount(two, account('2', 'sam')).accounts).toHaveLength(2);
    expect(() => addAccount(two, account('3', ' SAM '))).toThrow('already');
    expect(() => addAccount(two, account('3', ' '))).toThrow('needs a username');
  });

  it('lets only a superuser remove others', () => {
    expect(removeAccount(two, '2', '1').accounts).toHaveLength(1);
    expect(() => removeAccount(two, '1', '2')).toThrow('superuser');
    expect(() => removeAccount(two, '1', '1')).toThrow('yourself');
  });
});
