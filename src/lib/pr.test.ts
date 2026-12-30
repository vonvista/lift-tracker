import { describe, expect, it } from 'vitest';
import type { Log } from './data';
import { findRecord } from './pr';

const history: Log[] = [
  { id: 'a', exerciseId: 'bench', performedAt: '2026-03-01', unit: 'kg', sets: [{ weight: 100, reps: 5 }, { weight: 140, reps: 1, type: 'warmup' }] },
];
const find = (weight: number, reps: number, unit: 'kg' | 'lb' = 'kg') => findRecord(history, [], { weight, reps }, unit);

describe('findRecord', () => {
  it('sees a heavier weight or a better estimated max', () => {
    expect(find(102.5, 1)).toBe('weight');
    expect(find(100, 6)).toBe('e1rm');
    expect(find(100, 5)).toBeNull();
    expect(find(220.46, 5, 'lb')).toBeNull();
  });

  it('ignores warm-ups, first times and sets already beaten today', () => {
    expect(findRecord([], [], { weight: 200, reps: 5 }, 'kg')).toBeNull();
    expect(findRecord(history, [], { weight: 200, reps: 5, type: 'warmup' }, 'kg')).toBeNull();
    expect(findRecord(history, [{ weight: 110, reps: 5 }], { weight: 110, reps: 5 }, 'kg')).toBeNull();
  });
});
