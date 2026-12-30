import { describe, expect, it } from 'vitest';
import { adjust, minZoom, place, START } from './frame';

const frame = { width: 100, height: 200 };
const wide = { width: 400, height: 200 };

describe('photo framing', () => {
  it('starts covering the frame, centred', () => {
    expect(place(wide, frame, START)).toEqual({ x: -150, y: 0, width: 400, height: 200 });
  });

  it('pans without leaving a gap', () => {
    expect(adjust(START, wide, frame, { dx: 500, dy: 50 })).toEqual({ zoom: 1, x: 150, y: 0 });
  });

  it('zooms out to the whole photo, and no further than the limit', () => {
    expect(minZoom(wide, frame)).toBe(0.25);
    expect(place(wide, frame, adjust(START, wide, frame, { factor: 0.01 }))).toEqual({ x: 0, y: 75, width: 100, height: 50 });
    expect(adjust(START, wide, frame, { factor: 99 }).zoom).toBe(4);
  });
});
