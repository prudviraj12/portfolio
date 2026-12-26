export const TAU = Math.PI * 2;

export const clamp = (value: number, min = 0, max = 1): number => Math.min(max, Math.max(min, value));
export const lerp = (from: number, to: number, amount: number): number => from + (to - from) * amount;
export const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};
/** Map a value from one range to 0..1, clamped. */
export const progressBetween = (value: number, start: number, end: number): number =>
  start === end ? (value >= end ? 1 : 0) : clamp((value - start) / (end - start));

/** Frame-rate independent exponential approach. `lambda` is roughly "how many times per second". */
export const damp = (current: number, target: number, lambda: number, dt: number): number =>
  lerp(current, target, 1 - Math.exp(-lambda * dt));

export const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
export const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOutBack = (t: number, overshoot = 1.2): number =>
  1 + (overshoot + 1) * (t - 1) ** 3 + overshoot * (t - 1) ** 2;

/** A damped spring that can be retargeted at any moment without a jump in position or velocity. */
export class Spring {
  velocity = 0;
  constructor(
    public value: number,
    /** Angular frequency. Higher is snappier. */
    public stiffness = 12,
    /** 1 is critically damped, below 1 overshoots a little. */
    public damping = 1,
  ) {}

  step(target: number, dt: number): number {
    /* Semi-implicit integration in small steps, stable for long frames. */
    const steps = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / steps;
    const w = this.stiffness;
    for (let i = 0; i < steps; i++) {
      const acceleration = w * w * (target - this.value) - 2 * this.damping * w * this.velocity;
      this.velocity += acceleration * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }

  snap(value: number): void {
    this.value = value;
    this.velocity = 0;
  }
}

/** Small deterministic generator for layouts and particles. Never used for data. */
export const seeded = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
