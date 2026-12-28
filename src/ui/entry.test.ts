import { describe, expect, it } from 'vitest';
import { addExercise, addLogs, emptyContents } from '../lib/data';
import { chooseExercise, newDraft } from './entry';

const at = '2026-03-04T10:00:00.000Z';
const entry = { exerciseId: 'bench', weight: 135, unit: 'lb', reps: 8, sets: 4 } as const;
let contents = addExercise(emptyContents('t'), { id: 'bench', name: 'Bench press', muscle: 'Chest' });
contents = addExercise(contents, { id: 'squat', name: 'Squat', muscle: 'Quads' });
contents = addLogs(contents, '2026-03-01T10:00:00.000Z', [{ ...entry, id: 'old', weight: 100 }]);
contents = addLogs(contents, at, [{ ...entry, id: 'a', weight: 125 }, { ...entry, id: 'b' }]);

describe('chooseExercise', () => {
  it('fills in the latest log, and clears it again for an exercise with no history', () => {
    const bench = chooseExercise(newDraft('kg'), 'bench', contents);
    expect(bench).toMatchObject({ weight: '135', unit: 'lb', reps: '8', sets: '4' });
    expect(chooseExercise(bench, 'squat', contents)).toMatchObject({ weight: '', reps: '', sets: '3' });
  });

  it('keeps typed numbers', () => {
    const typed = { ...newDraft('lb'), weight: '50', reps: '5' };
    expect(chooseExercise(typed, 'squat', contents)).toMatchObject({ weight: '50', reps: '5' });
  });
});
