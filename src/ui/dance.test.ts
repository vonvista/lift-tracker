import { describe, expect, it } from 'vitest';
import { DANCE, FRAME_MS, poseAt } from './dance';

describe('login dance', () => {
  it('has a whole pose in every row', () => {
    expect(new Set(DANCE.map((pose) => pose.length))).toEqual(new Set([24]));
  });

  it('reaches each traced pose early, holds it, and loops', () => {
    expect(poseAt(FRAME_MS)).toEqual(DANCE[1]);
    expect(poseAt(FRAME_MS * 0.7)).toEqual(DANCE[1]);
    expect(poseAt(DANCE.length * FRAME_MS)).toEqual(DANCE[0]);
  });
});
