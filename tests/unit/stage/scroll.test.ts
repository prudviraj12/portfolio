import { describe, expect, it } from 'vitest';
import { dockHasRoom } from '@/components/shell/useDockAway';
import { parseEdge, progressOf } from '@/stage/runtime/scroll';

describe('scroll progress', () => {
  const across = (top: number): number =>
    progressOf(top, 400, 1000, parseEdge('top bottom'), parseEdge('bottom top'));

  it('runs from the moment a region enters until it has left', () => {
    expect(across(1000)).toBe(0);
    expect(across(300)).toBeCloseTo(0.5);
    expect(across(-400)).toBe(1);
  });

  it('stays within 0 and 1 outside of the region', () => {
    expect(across(4000)).toBe(0);
    expect(across(-4000)).toBe(1);
  });

  it('understands words and percentages', () => {
    expect(parseEdge('top 62%')).toEqual({ region: 0, view: 0.62 });
    expect(parseEdge('center center')).toEqual({ region: 0.5, view: 0.5 });
    expect(() => parseEdge('top somewhere')).toThrow();
  });

  it('answers yes or no for a region without any distance', () => {
    const at = (top: number): number =>
      progressOf(top, 0, 1000, parseEdge('top top'), parseEdge('bottom top'));
    expect(at(10)).toBe(0);
    expect(at(-10)).toBe(1);
  });
});

describe('dock', () => {
  const window = 900;
  it('stays where it has room of its own', () => {
    expect(dockHasRoom({ y: 0, page: 8000, window })).toBe(true);
    expect(dockHasRoom({ y: 7100, page: 8000, window })).toBe(true);
    expect(dockHasRoom({ y: 150, page: 1100, window })).toBe(true);
  });
  it('makes way in the middle of a long page', () => {
    expect(dockHasRoom({ y: 2000, page: 8000, window })).toBe(false);
  });
});
