import { describe, expect, it } from 'vitest';
import { addExercise, addLogs, newJournal } from '../lib/data';
import { chooseExercise, describeSets, editSet, fromRoutine, newDraft, toEntry, withSupersets } from './entry';

const at = '2026-03-04T10:00:00.000Z';
const sets = (count: number, weight: number) => Array.from({ length: count }, () => ({ weight, reps: 8 }));
const entry = { exerciseId: 'bench', unit: 'lb', sets: sets(4, 135) } as const;
let journal = addExercise(newJournal(), { id: 'bench', name: 'Bench press', muscle: 'Chest' });
journal = addExercise(journal, { id: 'squat', name: 'Squat', muscle: 'Quads' });
journal = addLogs(journal, '2026-03-01T10:00:00.000Z', [{ ...entry, id: 'old', sets: sets(3, 100) }]);
journal = addLogs(journal, at, [{ ...entry, id: 'a', sets: sets(4, 125) }, { ...entry, id: 'b' }]);

const numbers = (draft: { sets: { weight: string; reps: string }[] }) => draft.sets.map((s) => `${s.weight}x${s.reps}`);

describe('chooseExercise', () => {
  it('fills in the latest log, and clears it again for an exercise with no history', () => {
    const bench = chooseExercise(newDraft('kg'), 'bench', journal);
    expect(bench).toMatchObject({ unit: 'lb', rest: '90' });
    expect(numbers(bench)).toEqual(Array(4).fill('135x8'));
    expect(numbers(chooseExercise(bench, 'squat', journal))).toEqual(Array(3).fill('x'));
  });

  it('keeps typed numbers', () => {
    const draft = newDraft('lb');
    const typed = { ...draft, sets: editSet(draft.sets, 0, { weight: '50' }) };
    expect(numbers(chooseExercise(typed, 'squat', journal))).toEqual(Array(3).fill('50x'));
  });
});

describe('sets', () => {
  it('carries typing down to matching sets only', () => {
    let { sets: all } = newDraft('lb');
    all = editSet(all, 0, { weight: '1' });
    all = editSet(all, 0, { weight: '10' });
    all = editSet(all, 1, { weight: '20' });
    expect(all.map((s) => s.weight)).toEqual(['10', '20', '20']);
  });

  it('turns a routine into drafts with the right number of sets and supersets', () => {
    const items = [
      { exerciseId: 'bench', sets: 2 },
      { exerciseId: 'squat', sets: 1, linked: true },
    ];
    const drafts = fromRoutine({ id: 'r', name: 'R', items }, journal);
    expect(drafts.map((d) => d.sets.length)).toEqual([2, 1]);
    drafts[1]!.sets = editSet(drafts[1]!.sets, 0, { weight: '50', reps: '5', rpe: '8' });
    const entries = withSupersets(drafts.map((d) => toEntry(d, journal)), drafts);
    expect(entries[0]?.superset).toBe(entries[0]?.id);
    expect(entries[1]?.superset).toBe(entries[0]?.id);
    expect(entries[1]?.sets).toEqual([{ weight: 50, reps: 5, rpe: 8 }]);
  });

  it('counts equal sets together', () => {
    expect(describeSets([{ weight: 45, reps: 10, type: 'warmup' }, ...sets(3, 135)], 'lb', String)).toBe(
      '45 lb × 10 (warm-up), 135 lb × 8 × 3',
    );
  });
});
