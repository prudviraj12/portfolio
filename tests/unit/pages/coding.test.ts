import { describe, expect, it } from 'vitest';
import { layOut, level, longDate } from '@/features/coding/city';

const year = Array.from({ length: 365 }, (_, i) => ({
  date: new Date(Date.UTC(2025, 11, 27) + i * 86_400_000).toISOString().slice(0, 10),
  count: i % 5,
}));

describe('the city', () => {
  const { plots, months } = layOut(year);
  it('gives every day a plot of its own', () => {
    expect(plots).toHaveLength(365);
    expect(new Set(plots.map(({ x, z }) => `${x.toFixed(2)} ${z.toFixed(2)}`)).size).toBe(365);
  });
  it('has twelve districts, the newest at the front on the right', () => {
    expect(months).toHaveLength(12);
    const newest = months.at(-1)!;
    expect(newest.date).toBe('2026-12-01');
    for (const month of months) {
      expect(month.x).toBeLessThanOrEqual(newest.x);
      expect(month.z).toBeLessThanOrEqual(newest.z);
    }
  });
  it('stands around the middle', () => {
    const middle = (values: number[]): number => (Math.min(...values) + Math.max(...values)) / 2;
    expect(Math.abs(middle(plots.map((plot) => plot.z)))).toBeLessThan(1);
    expect(Math.abs(middle(plots.map((plot) => plot.x)))).toBeLessThan(2);
  });
});

it('survives a year without any activity', () => expect(level(0, 0)).toBe(0));
it('writes dates in full', () => expect(longDate('2026-12-26')).toBe('Saturday, 26 December 2026'));
