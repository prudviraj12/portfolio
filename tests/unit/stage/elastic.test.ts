import { describe, expect, it } from 'vitest';
import { CUT_SPEED, Elastic, wrapAngle, type Touch } from '@/stage/metal/Elastic';

const away: Touch = { at: [0, 0, 0], speed: [0, 0, 0], near: 0, drift: [0, 0, 0], held: false };
const run = (
  metal: Elastic,
  touch: Partial<Touch>,
  seconds: number,
  idle: number | null = null,
  step = 1 / 60,
) => {
  for (let t = 0; t < seconds; t += step) metal.update({ ...away, ...touch }, step, idle, false, 1);
};

describe('elastic metal', () => {
  it('is untouched and quiet at rest', () => {
    const metal = new Elastic();
    run(metal, {}, 1);
    expect(metal.bent).toBe(false);
    expect(metal.busy).toBe(false);
  });

  it('reaches for a near pointer, gives way under a press, and recovers completely', () => {
    const metal = new Elastic();
    run(metal, { near: 1 }, 0.6);
    expect(metal.pull.value).toBeGreaterThan(0.6);
    run(metal, { near: 1, held: true }, 0.6);
    expect(metal.pull.value).toBeLessThan(-0.4);
    run(metal, {}, 2);
    expect(Math.abs(metal.pull.value)).toBeLessThan(0.004);
    expect(metal.bent).toBe(false);
  });

  it('is dragged further by a faster pointer, but never beyond its limit', () => {
    const flick = (speed: number): number => {
      const metal = new Elastic();
      run(metal, { near: 0.5, speed: [speed, 0, 0] }, 0.5);
      return Math.hypot(...metal.flick);
    };
    expect(flick(8)).toBeGreaterThan(flick(2) * 1.5);
    expect(flick(500)).toBeLessThan(0.45);
  });

  it('parts under a quick stroke, across the stroke and where the pointer went through', () => {
    const metal = new Elastic();
    metal.update(
      { ...away, near: 1, at: [0.1, 0.3, 0.4], speed: [CUT_SPEED * 2, 0, 0] },
      1 / 60,
      null,
      false,
      1,
    );
    expect(metal.axis.map(Math.abs)).toEqual([0, 1, 0]);
    expect(metal.cutAt).toBeCloseTo(0.3);
    run(metal, {}, 0.12);
    expect(metal.opening).toBeGreaterThan(0.1);
    run(metal, {}, 2.5);
    expect(metal.opening).toBeLessThan(0.002);
  });

  it('does not part when the pointer passes at a distance or slowly', () => {
    const metal = new Elastic();
    run(metal, { near: 0.2, speed: [CUT_SPEED * 3, 0, 0] }, 0.1);
    run(metal, { near: 1, speed: [CUT_SPEED * 0.7, 0, 0] }, 0.1);
    expect(metal.opening).toBe(0);
  });

  it('keeps the momentum of the hand, then returns to the front of a form that has one', () => {
    const metal = new Elastic();
    for (let i = 0; i < 12; i++) {
      metal.drag(0.08, 0.02, 1 / 60);
      metal.update({ ...away, near: 1, held: true }, 1 / 60, null, false, 1);
    }
    const released = metal.yaw;
    run(metal, {}, 0.2);
    expect(metal.yaw).not.toBeCloseTo(released, 1);
    run(metal, {}, 6);
    expect(Math.abs(metal.yaw)).toBeLessThan(0.02);
    expect(Math.abs(metal.pitch)).toBeLessThan(0.02);
    expect(metal.busy).toBe(false);
  });

  it('falls back into the slow turn of a form that spins, without counting that turn as activity', () => {
    const metal = new Elastic();
    metal.drag(0.4, 0, 1 / 60);
    run(metal, {}, 8, 0.1);
    expect(metal.yawSpeed).toBeCloseTo(0.1, 2);
    expect(metal.busy).toBe(false);
    expect(metal.bent).toBe(false);
  });

  it('never tips over, however far it is pulled', () => {
    const metal = new Elastic();
    for (let i = 0; i < 400; i++) metal.drag(0, 0.05, 1 / 60);
    expect(metal.pitch).toBeLessThan(4);
    const before = metal.pitch;
    metal.drag(0, 0.05, 1 / 60);
    expect(metal.pitch - before).toBeLessThan(0.02);
  });

  it('comes to the same place at any frame rate', () => {
    const at = (step: number): number => {
      const metal = new Elastic();
      run(metal, { near: 1, speed: [3, 1, 0] }, 0.4, null, step);
      return metal.pull.value;
    };
    expect(at(1 / 144)).toBeCloseTo(at(1 / 30), 1);
  });

  it('stands still at once when asked to', () => {
    const metal = new Elastic();
    metal.drag(1, 0.2, 1 / 60);
    run(metal, { near: 1, speed: [30, 0, 0] }, 0.2);
    metal.still();
    expect([metal.yaw, metal.pitch, metal.opening, metal.twist]).toEqual([0, 0, 0, 0]);
    expect(metal.bent).toBe(false);
  });

  it('wraps angles the short way round', () => {
    expect(wrapAngle(Math.PI * 2 + 0.1)).toBeCloseTo(0.1);
    expect(wrapAngle(-Math.PI * 3.5)).toBeCloseTo(Math.PI / 2);
  });
});
