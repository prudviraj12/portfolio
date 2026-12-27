import { describe, expect, it } from 'vitest';
import { wayThrough, writtenAt } from '@/features/projects/opd-triage/route';

describe('the line through the OPD page', () => {
  it('passes every corner on its way', () => {
    const points = wayThrough([
      { x: 60, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 400 },
      { x: 90, y: 400 },
    ]);
    expect(points.slice(0, 2)).toEqual([60, 0]);
    expect(points.slice(-2)).toEqual([90, 400]);
    const when = writtenAt(points);
    expect(when).toHaveLength(points.length / 2);
    expect(when.every((value, i) => i === 0 || value >= when[i - 1]!)).toBe(true);
  });

  /* A page that is just being replaced has no measures any more. This used to run until the memory was full. */
  it.each([Number.NaN, Number.POSITIVE_INFINITY])('ends when a measure is %s', (missing) => {
    const points = wayThrough([
      { x: missing, y: 0 },
      { x: 20, y: missing, beat: { at: missing, length: 190, height: 9 } },
      { x: 20, y: 400 },
    ]);
    expect(points.length).toBeLessThan(400);
  });
});
