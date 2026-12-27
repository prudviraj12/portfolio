import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { beatsPerFrame, stageLoop, SWAY } from '@/stage/runtime/loop';

describe('pace', () => {
  it.each([
    [60, 60],
    [75, 75],
    [90, 90],
    [120, 60],
    [144, 72],
    [165, 55],
    [240, 60],
  ])('lets the metal sway evenly on a display of %i Hz', (display, frames) => {
    expect(display / beatsPerFrame(1000 / display, 1000 / 62)).toBe(frames);
  });
});

/** A browser with a display of 60 Hz and a clock that only moves with its frames. */
describe('render loop', () => {
  /* Never set back: the loop is one object for the whole page and remembers. */
  let now = 1000;
  let waiting: FrameRequestCallback[] = [];
  let asked = 0;
  let drawn: { time: number; dt: number }[] = [];
  let remove = (): unknown => undefined;
  const run = (seconds: number, display = 60): void => {
    const end = now + seconds * 1000;
    while (now < end) {
      now += 1000 / display;
      const batch = waiting;
      waiting = [];
      for (const callback of batch) callback(now);
    }
  };

  beforeEach(() => {
    waiting = [];
    asked = 0;
    drawn = [];
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      asked++;
      waiting.push(callback);
      return asked;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {
      waiting = [];
    });
    stageLoop.start();
    remove = stageLoop.add((time, dt) => drawn.push({ time, dt }));
  });
  afterEach(() => {
    remove();
    stageLoop.hold(SWAY, false);
    stageLoop.hold('scene', false);
    stageLoop.setCovered(false);
    stageLoop.stop();
    run(1);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('asks for no frames at all once nothing moves', () => {
    run(3);
    const before = asked;
    run(10);
    expect(asked).toBe(before);
    expect(waiting).toHaveLength(0);
  });

  it('has only ever one request under way, however often it is poked', () => {
    for (let i = 0; i < 20; i++) stageLoop.poke();
    expect(waiting).toHaveLength(1);
    run(0.2);
    for (let i = 0; i < 20; i++) stageLoop.touch();
    expect(waiting).toHaveLength(1);
  });

  it('keeps going while somebody holds it, and comes to rest without the visitor', () => {
    stageLoop.touch();
    stageLoop.hold(SWAY, true);
    run(30);
    drawn = [];
    run(1);
    expect(drawn.length).toBeGreaterThan(50);
    run(30);
    drawn = [];
    run(5);
    expect(drawn).toHaveLength(0);
    expect(waiting).toHaveLength(0);
  });

  it('learns how fast the display is', () => {
    stageLoop.touch();
    stageLoop.hold(SWAY, true);
    run(3, 144);
    drawn = [];
    run(1, 144);
    expect(drawn.length).toBeGreaterThanOrEqual(71);
    expect(drawn.length).toBeLessThanOrEqual(73);
    run(12);
    drawn = [];
    run(1);
    expect(drawn.length).toBeGreaterThan(50);
  });

  it('wakes up where it stopped, without a jump in time', () => {
    stageLoop.hold(SWAY, true);
    run(70);
    const last = drawn.at(-1)!.time;
    drawn = [];
    stageLoop.touch();
    run(0.5);
    expect(drawn.length).toBeGreaterThan(20);
    expect(drawn[0]!.time - last).toBeLessThan(0.1);
    expect(Math.max(...drawn.map(({ dt }) => dt))).toBeLessThanOrEqual(1 / 15);
  });

  it('sleeps behind opaque content', () => {
    stageLoop.hold('scene', true);
    run(1);
    stageLoop.setCovered(true);
    run(0.1);
    drawn = [];
    run(2);
    expect(drawn).toHaveLength(0);
    stageLoop.setCovered(false);
    run(1);
    expect(drawn.length).toBeGreaterThan(50);
  });

  it('knows a swaying form from something that is going on', () => {
    run(2);
    stageLoop.hold(SWAY, true);
    run(2);
    expect(stageLoop.busy).toBe(false);
    stageLoop.hold('scene', true);
    run(0.2);
    expect(stageLoop.busy).toBe(true);
  });
});
