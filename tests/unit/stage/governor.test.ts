import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QualityGovernor, type Quality } from '@/stage/runtime/governor';

describe('quality governor', () => {
  let now = 0;
  let applied: Quality[] = [];
  let governor: QualityGovernor;
  /** Frames of this length for so many seconds. */
  const frames = (ms: number, seconds: number): void => {
    for (let t = 0; t < seconds * 1000; t += ms) {
      now += ms;
      governor.sample(ms);
    }
  };

  beforeEach(() => {
    now = 0;
    applied = [];
    governor = new QualityGovernor(
      'high',
      (quality) => applied.push(quality),
      () => now,
    );
    governor.enter('home');
  });

  it('leaves a smooth page alone', () => {
    frames(8, 20);
    expect(applied).toEqual([]);
  });

  it('lowers the resolution before it gives up any detail', () => {
    frames(25, 5);
    expect(applied[0]).toEqual({ scale: 0.9, tier: 'high' });
    frames(25, 30);
    expect(governor.quality.tier).not.toBe('high');
    const firstTier = applied.findIndex((quality) => quality.tier !== 'high');
    expect(applied[firstTier - 1]).toEqual({ scale: 0.7, tier: 'high' });
  });

  it('gives everything back when the machine has calmed down, every time', () => {
    for (let round = 0; round < 6; round++) {
      frames(34, 12);
      expect(governor.quality.scale < 1 || governor.quality.tier !== 'high').toBe(true);
      frames(8, 240);
      expect(governor.quality).toEqual({ scale: 1, tier: 'high' });
    }
  });

  it('waits longer after an attempt that failed, so quality does not flicker', () => {
    const slowAtFull = (): void => {
      const { scale, tier } = governor.quality;
      const ms = scale === 1 && tier === 'high' ? 24 : 10;
      now += ms;
      governor.sample(ms);
    };
    while (now < 600_000) slowAtFull();
    /* Ten minutes on the edge. */
    expect(applied.length).toBeLessThan(24);
  });

  it('judges every page for itself', () => {
    frames(25, 6);
    expect(governor.quality.scale).toBeLessThan(1);
    applied = [];
    governor.enter('about');
    expect(applied).toEqual([{ scale: 1, tier: 'high' }]);
    governor.enter('home');
    expect(governor.quality.scale).toBeLessThan(1);
  });

  it('never goes above the level it started with', () => {
    const apply = vi.fn();
    const low = new QualityGovernor('low', apply, () => now);
    low.enter('home');
    for (let i = 0; i < 20_000; i++) {
      now += 8;
      low.sample(8);
    }
    expect(apply).not.toHaveBeenCalled();
    expect(low.quality).toEqual({ scale: 1, tier: 'low' });
  });

  it('ignores pauses and the frames it was asked to forgive', () => {
    governor.sample(5000);
    governor.forgive(500);
    frames(40, 10);
    expect(applied).toEqual([]);
  });
});
