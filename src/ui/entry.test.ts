import { describe, expect, it } from 'vitest';
import { addExercise, addLogs, newProfile } from '../lib/data';
import { chooseExercise, newDraft } from './entry';

const at = '2026-03-04T10:00:00.000Z';
const entry = { exerciseId: 'bench', weight: 135, unit: 'lb', reps: 8, sets: 4 } as const;
let profile = addExercise(newProfile('p', 'P'), { id: 'bench', name: 'Bench press', muscle: 'Chest' });
profile = addExercise(profile, { id: 'squat', name: 'Squat', muscle: 'Quads' });
profile = addLogs(profile, '2026-03-01T10:00:00.000Z', [{ ...entry, id: 'old', weight: 100 }]);
profile = addLogs(profile, at, [{ ...entry, id: 'a', weight: 125 }, { ...entry, id: 'b' }]);

describe('chooseExercise', () => {
  it('fills in the latest log, and clears it again for an exercise with no history', () => {
    const bench = chooseExercise(newDraft('kg'), 'bench', profile);
    expect(bench).toMatchObject({ weight: '135', unit: 'lb', reps: '8', sets: '4' });
    expect(chooseExercise(bench, 'squat', profile)).toMatchObject({ weight: '', reps: '', sets: '3' });
  });

  it('keeps typed numbers', () => {
    const typed = { ...newDraft('lb'), weight: '50', reps: '5' };
    expect(chooseExercise(typed, 'squat', profile)).toMatchObject({ weight: '50', reps: '5' });
  });
});
