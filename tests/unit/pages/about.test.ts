import { describe, expect, it } from 'vitest';
import { FLAT, fallen, kick, resting, standing, step, type Pitch } from '@/features/about/pitch';

const row = [10, 13, 16, 19].map((x) => ({ x, width: 1.6, height: 4 }));
const run = (pitch: Pitch, seconds: number): Pitch => {
  let now = pitch;
  for (let t = 0; t < seconds; t += 1 / 120) now = step(now, 1 / 120, 24);
  return now;
};

describe('the pitch', () => {
  it('is at rest until somebody kicks', () => {
    expect(resting(standing(row))).toBe(true);
    expect(fallen(run(standing(row), 2))).toBe(0);
  });
  it('knocks symbols over, and they end up flat', () => {
    const after = run(kick(standing(row)), 9);
    expect(fallen(after)).toBeGreaterThanOrEqual(3);
    for (const pin of after.pins) expect([0, FLAT]).toContain(Math.abs(pin.lean));
  });
  it('comes to rest inside the field', () => {
    const after = run(kick(standing(row)), 9);
    expect(resting(after)).toBe(true);
    expect(after.x).toBeGreaterThanOrEqual(0);
    expect(after.x).toBeLessThanOrEqual(24);
    expect(after.y).toBe(0);
  });
  it('gives the same result for the same kick', () => {
    expect(run(kick(standing(row)), 3)).toEqual(run(kick(standing(row)), 3));
  });
});
