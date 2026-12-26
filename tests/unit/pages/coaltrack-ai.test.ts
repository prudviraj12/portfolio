import { describe, expect, it } from 'vitest';
import {
  between,
  mineFor,
  rideView,
  SHAFT,
  toWindow,
  wholeView,
} from '@/features/projects/coaltrack-ai/mine';
import {
  crossing,
  LIMIT,
  MOST_DUST,
  MOST_GAS,
  ROLES,
  score,
  SEVERITIES,
  severityOf,
  START,
  tell,
} from '@/features/projects/coaltrack-ai/risk';

const calm = { gas: 0.2, dust: 80 };
const bad = { gas: 1.8, dust: 320 };

describe('risk score', () => {
  it('runs from 0 to 100 and survives impossible readings', () => {
    expect(score({ gas: 0, dust: 0 })).toBe(0);
    expect(score({ gas: MOST_GAS, dust: MOST_DUST })).toBe(100);
    expect(score({ gas: 99, dust: Number.NaN })).toBe(60);
  });
  it('warns above 60 and not at 60', () => {
    expect(severityOf(LIMIT)).toBe('medium');
    expect(severityOf(LIMIT + 1)).toBe('high');
    expect([0, 31, 61, 81].map(severityOf)).toEqual(SEVERITIES);
  });
  it('starts below the limit in every area of the mine', () => {
    for (const area of mineFor(false).areas) expect(score(START[area.id]!)).toBeLessThanOrEqual(LIMIT);
  });
});

describe('the log', () => {
  it('writes a line only when the limit is crossed', () => {
    expect(crossing('Haul road', calm, bad)).toMatchObject({ over: true });
    expect(crossing('Haul road', bad, calm)).toMatchObject({ over: false });
    expect(crossing('Haul road', calm, { ...calm, dust: 90 })).toBeNull();
    expect(crossing('Haul road', bad, { ...bad, gas: 1.9 })).toBeNull();
  });
});

describe('five roles', () => {
  it('each read something different about the same event', () => {
    const told = ROLES.map((role) => tell(role, 'Haul road', bad));
    expect(new Set(told).size).toBe(ROLES.length);
    for (const text of told) expect(text).toContain('Haul road');
  });
  it('keep readings away from the worker and the administrator', () => {
    for (const role of ['Mine worker', 'Administrator'] as const)
      expect(tell(role, 'Haul road', bad)).not.toMatch(/\d/);
  });
});

describe('the drawing', () => {
  it.each([
    [1440, 900, false],
    [390, 844, true],
    [768, 1024, false],
  ])('fits every sensor into its place at %i by %i', (width, height, narrow) => {
    const mine = mineFor(narrow);
    const box = { left: width * 0.4, top: 0, width: width * 0.6, height: height * 0.8 };
    const view = wholeView(mine, box, width, height);
    for (const area of mine.areas) {
      const at = toWindow(view, area.x, mine.levels[area.level]!.depth, width, height);
      expect(at.x).toBeGreaterThan(box.left);
      expect(at.x).toBeLessThan(box.left + box.width);
      expect(at.y).toBeGreaterThan(box.top);
      expect(at.y).toBeLessThan(box.top + box.height);
      /* And stands inside its own tunnel. */
      const level = mine.levels[area.level]!;
      expect(area.x).toBeGreaterThan(level.from);
      expect(area.x).toBeLessThan(level.to);
    }
  });
  it('keeps the shaft in sight during the whole ride', () => {
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ] as const)
      for (const t of [0, 0.5, 1]) {
        const at = toWindow(rideView(t, width, height), SHAFT, 0, width, height);
        expect(at.x).toBeGreaterThan(0);
        expect(at.x).toBeLessThan(width / 2);
      }
  });
  it('blends two views exactly at both ends', () => {
    const a = { x: 1, y: 2, scale: 8 };
    const b = { x: 5, y: 9, scale: 2 };
    expect(between(a, b, 0)).toEqual(a);
    expect(between(a, b, 1)).toEqual(b);
  });
});
