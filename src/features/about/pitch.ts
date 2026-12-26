/** A small rolling ball and a row of standing symbols. Lengths are in ball radii, time in seconds. */
export interface Pin {
  /** Where its foot stands. */
  x: number;
  height: number;
  width: number;
  /** Lean in radians. A quarter turn is flat on the ground. */
  lean: number;
  spin: number;
  slide: number;
}
export interface Pitch {
  x: number;
  y: number;
  vx: number;
  vy: number;
  turn: number;
  pins: Pin[];
}

const GRAVITY = 34;
export const FLAT = Math.PI / 2;

export function standing(places: readonly { x: number; width: number; height: number }[]): Pitch {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    turn: 0,
    pins: places.map((place) => ({ ...place, lean: 0, spin: 0, slide: 0 })),
  };
}
export const kick = (pitch: Pitch, power = 1): Pitch => ({
  ...pitch,
  x: 0,
  y: 0,
  vx: 21 * power,
  vy: 11.5 * power,
});

/** One short step. The ball bounces, rolls out, and whatever it meets falls over and slows it down. */
export function step(pitch: Pitch, dt: number, end: number): Pitch {
  let { x, y, vx, vy } = pitch;
  vy -= GRAVITY * dt;
  x += vx * dt;
  y += vy * dt;
  if (y <= 0) {
    y = 0;
    vy = vy < -2.2 ? -vy * 0.56 : 0;
    /* Grass. */
    vx *= Math.exp(-0.55 * dt);
    if (vy === 0) vx -= Math.sign(vx) * Math.min(Math.abs(vx), 2.6 * dt);
  }
  if (x > end) {
    x = end;
    vx = -vx * 0.42;
  }
  if (x < 0 && vx < 0) {
    x = 0;
    vx = 0;
  }
  const pins = pitch.pins.map((pin) => {
    let { lean, spin, slide } = pin;
    let foot = pin.x;
    const reach = Math.abs(x - foot) < 1 + pin.width / 2;
    if (reach && lean < 0.35 && y < pin.height && Math.abs(vx) > 0.8) {
      const hit = Math.min(1, Math.abs(vx) / 12);
      /* Struck high it topples at once, struck low it is also pushed along. */
      spin = Math.sign(vx) * (2.4 + 5.5 * hit * (0.5 + y / pin.height));
      slide = vx * 0.34 * (1 - (0.5 * y) / pin.height);
      lean = Math.max(lean, 0.36) * Math.sign(vx);
      vx *= 0.8;
    }
    if (lean !== 0) {
      spin += Math.sign(lean) * 11 * Math.sin(Math.abs(lean)) * dt;
      lean += spin * dt;
      if (Math.abs(lean) >= FLAT) {
        lean = Math.sign(lean) * FLAT;
        spin = Math.abs(spin) > 1.4 ? -spin * 0.26 : 0;
      }
      foot += slide * dt;
      slide *= Math.exp(-3.4 * dt);
    }
    return { ...pin, x: foot, lean, spin, slide };
  });
  return { x, y, vx, vy, turn: pitch.turn + (x - pitch.x), pins };
}
export const resting = ({ vx, vy, y, pins }: Pitch): boolean =>
  Math.abs(vx) < 0.05 &&
  vy === 0 &&
  y === 0 &&
  pins.every(
    (pin) => pin.lean === 0 || (Math.abs(pin.lean) === FLAT && pin.spin === 0 && Math.abs(pin.slide) < 0.05),
  );
export const fallen = ({ pins }: Pitch): number => pins.filter((pin) => pin.lean !== 0).length;
