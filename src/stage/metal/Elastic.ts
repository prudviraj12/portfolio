import { clamp, damp, smoothstep, Spring, TAU } from '@/lib/math';

export type Triple = [number, number, number];

/** What happened since the last frame, in the metal's own space, where the form is about one unit large. */
export interface Touch {
  /** Where the pointer is, a little in front of the form. */
  at: Triple;
  /** Speed of the pointer there, units per second. */
  speed: Triple;
  /** How close the pointer is to the form, 0 to 1. */
  near: number;
  /** Speed of the whole form through the page, units per second. */
  drift: Triple;
  /** The visitor holds the form. */
  held: boolean;
}

const triple = (stiffness: number, damping: number): [Spring, Spring, Spring] => [
  new Spring(0, stiffness, damping),
  new Spring(0, stiffness, damping),
  new Spring(0, stiffness, damping),
];

const length = (v: Triple): number => Math.hypot(v[0], v[1], v[2]);

/** The same direction, never longer than `most`, and approaching that limit softly. */
const soft = (v: Triple, gain: number, most: number): Triple => {
  const long = length(v) * gain;
  if (long < 1e-6) return [0, 0, 0];
  const k = (most * Math.tanh(long / most)) / length(v);
  return [v[0] * k, v[1] * k, v[2] * k];
};

export const wrapAngle = (angle: number): number => {
  const a = (angle + Math.PI) % TAU;
  return (a < 0 ? a + TAU : a) - Math.PI;
};

/** Pointer speed, in forms per second, from which a stroke across the metal cuts it. */
export const CUT_SPEED = 9;
const WIDEST = 0.42;

/**
 * How the metal gives way and comes back. No drawing in here: numbers in, numbers out, so every rule can be tested.
 *
 * Everything is a spring that takes over whatever it is doing at that moment, so touching, letting go and touching
 * again never has to wait for anything.
 */
export class Elastic {
  /** Rotation given by hand and by its momentum, on top of the resting pose. Radians. */
  yaw = 0;
  pitch = 0;
  yawSpeed = 0;
  pitchSpeed = 0;

  /** Strength of the pull towards the pointer. Negative while a finger or button presses into the metal. */
  readonly pull = new Spring(0, 17, 0.5);
  private readonly smear = triple(16, 0.34);
  private readonly trail = triple(13, 0.3);
  private readonly wring = new Spring(0, 12, 0.32);
  private readonly gap = new Spring(0, 10.5, 0.5);
  private readonly turn = new Spring(0, 8, 0.45);
  /** Direction in which the two parts move away from each other, and where between them the cut goes through. */
  readonly axis: Triple = [0, 1, 0];
  cutAt = 0;
  private healed = 0;
  /** Speed of its own slow turn, which is not a sign of anything going on. */
  private own = 0;

  get flick(): Triple {
    return [this.smear[0].value, this.smear[1].value, this.smear[2].value];
  }

  get lag(): Triple {
    return [this.trail[0].value, this.trail[1].value, this.trail[2].value];
  }

  get twist(): number {
    return this.wring.value;
  }

  get opening(): number {
    return Math.max(0, this.gap.value);
  }

  /** How much thinner the liquid necks between the parts are. Beyond the thickness of the form they tear. */
  get thinning(): number {
    return 0.4 * smoothstep(0.03, 0.24, this.opening);
  }

  get cutTurn(): number {
    return this.turn.value * smoothstep(0, 0.12, this.opening);
  }

  /** Whether anything is bent at all. When not, the shader takes its short path. */
  get bent(): boolean {
    return (
      Math.abs(this.pull.value) > 0.004 ||
      length(this.flick) > 0.0015 ||
      length(this.lag) > 0.0008 ||
      Math.abs(this.wring.value) > 0.002 ||
      this.opening > 0.002
    );
  }

  /** Still moving by itself, so more frames are needed. */
  get busy(): boolean {
    const springs = [this.pull, ...this.smear, ...this.trail, this.wring, this.gap];
    return (
      springs.some((spring) => Math.abs(spring.velocity) > 0.004) || Math.abs(this.yawSpeed - this.own) > 0.02
    );
  }

  /** Turn by hand. Angles in radians, `dt` since the last movement in seconds. */
  drag(yaw: number, pitch: number, dt: number): void {
    const time = Math.max(dt, 1 / 240);
    this.yaw += yaw;
    /* Tilting becomes harder the further it goes. */
    this.pitch += pitch * (1 - smoothstep(0.35, 1.15, Math.abs(this.pitch)) * 0.85);
    this.yawSpeed = clamp(this.yawSpeed * 0.55 + (yaw / time) * 0.45, -14, 14);
    this.pitchSpeed = clamp(this.pitchSpeed * 0.55 + (pitch / time) * 0.45, -8, 8);
  }

  /** Part the metal along a line. `axis` points from one part to the other. */
  cut(axis: Triple, at: number, force: number): void {
    const long = length(axis);
    if (long < 1e-4 || this.opening > 0.05) return;
    for (const i of [0, 1, 2] as const) this.axis[i] = axis[i] / long;
    this.cutAt = clamp(at, -0.55, 0.55);
    this.gap.velocity = Math.max(this.gap.velocity, 5.2 * clamp(force, 0.35, 1));
    this.turn.velocity += (force > 0.7 ? 1 : -1) * 2.4;
    this.healed = 0.45;
  }

  /** The form starts to change. A short wrench shows at once that the metal has understood. */
  startle(direction: number): void {
    this.wring.velocity += direction * 3.4;
    this.pull.velocity -= 1.6;
  }

  /**
   * `idle` is the speed at which the form turns by itself. Forms that have to be read from the front (`null`) come
   * back to their pose, quickly while they are `changing`.
   */
  update(touch: Touch, dt: number, idle: number | null, changing: boolean, spinning: number): void {
    const { near, held } = touch;
    const reach = held ? -0.62 * near : near * 0.85;
    this.pull.step(reach, dt);

    const smear = soft(touch.speed, 0.034 * near, 0.3);
    const trail = soft(touch.drift, 0.045, 0.17);
    for (const i of [0, 1, 2] as const) {
      this.smear[i].step(smear[i], dt);
      this.trail[i].step(trail[i], dt);
    }

    this.healed = Math.max(0, this.healed - dt);
    const fast = length(touch.speed);
    if (!held && near > 0.55 && fast > CUT_SPEED && this.healed === 0) {
      const [x, y, z] = touch.speed;
      /* The parts move across the stroke, and the cut passes through the place where the pointer is. */
      const axis: Triple = [-y, x, 0];
      if (Math.abs(z) > Math.hypot(x, y)) axis[0] = z;
      const long = length(axis) || 1;
      this.cut(
        axis,
        (touch.at[0] * axis[0] + touch.at[1] * axis[1] + touch.at[2] * axis[2]) / long,
        fast / (CUT_SPEED * 2.4),
      );
    }
    this.gap.step(0, dt);
    if (this.gap.value > WIDEST) {
      this.gap.value = WIDEST;
      this.gap.velocity = Math.min(0, this.gap.velocity);
    }
    this.turn.step(0, dt);

    if (held) {
      this.yawSpeed = damp(this.yawSpeed, 0, 9, dt);
      this.pitchSpeed = damp(this.pitchSpeed, 0, 9, dt);
    } else {
      if (idle === null) {
        const stiffness = changing ? 15 : 4.2;
        const back = wrapAngle(this.yaw);
        /* While it still has momentum from the hand it is allowed to spend it. */
        const free = changing ? 1 : 1 - smoothstep(1.2, 5, Math.abs(this.yawSpeed)) * 0.8;
        this.yaw = back;
        this.spring('yaw', stiffness, free, dt);
      } else {
        this.yawSpeed = damp(this.yawSpeed, idle * spinning, changing ? 9 : 1.5, dt);
        this.yaw = wrapAngle(this.yaw + this.yawSpeed * dt);
      }
      this.spring('pitch', changing ? 15 : 3.8, 1, dt);
    }
    /* Its own slow turn is no strain. Only what the hand adds shows in the metal. */
    this.own = (idle ?? 0) * spinning;
    this.wring.step(clamp((this.yawSpeed - this.own) * 0.085, -0.75, 0.75), dt);
  }

  private spring(axis: 'yaw' | 'pitch', stiffness: number, share: number, dt: number): void {
    const speed = axis === 'yaw' ? 'yawSpeed' : 'pitchSpeed';
    const steps = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this[speed] +=
        (-stiffness * stiffness * share * this[axis] - 1.9 * stiffness * this[speed] * share) * h;
      this[speed] *= Math.exp(-(1 - share) * 2.4 * h);
      this[axis] += this[speed] * h;
    }
  }

  /** At rest at once, for visitors who asked for less motion. */
  still(): void {
    this.yaw = this.pitch = this.yawSpeed = this.pitchSpeed = this.healed = 0;
    for (const spring of [this.pull, ...this.smear, ...this.trail, this.wring, this.gap, this.turn])
      spring.snap(0);
  }
}
