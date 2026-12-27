import { clamp, damp, lerp, smoothstep } from '@/lib/math';
import type { Status } from './order';

/**
 * The way of the paper through the press, seen from the side, and where every sheet is on it.
 * Lengths are shares of half the height of the press. Nothing in here knows about 3D, so it can be tested.
 */
export const SHEET = { length: 1.27, width: 1.8 } as const;
/** More sheets than this only make the pile thicker. */
export const MOST_SHEETS = 7;

export interface Track {
  /** Place and direction (x, y, tx, ty) at equal distances along the way. */
  points: Float32Array;
  count: number;
  /** Distance between two points. */
  step: number;
  length: number;
  /** Distances along the way. */
  stations: Record<'tray' | 'lamp' | 'out' | 'counter', number>;
}

/** Follow the height `y(x)` from one end to the other and mark equal distances on it. */
export function sample(
  y: (x: number) => number,
  from: number,
  to: number,
  count: number,
): { points: Float32Array; step: number; length: number; distance: (x: number) => number } {
  const fine = 2400;
  const lengths = new Float32Array(fine + 1);
  const at = (i: number): number => lerp(from, to, i / fine);
  for (let i = 1; i <= fine; i++)
    lengths[i] = lengths[i - 1]! + Math.hypot(at(i) - at(i - 1), y(at(i)) - y(at(i - 1)));
  const length = lengths[fine]!;
  const step = length / (count - 1);
  const points = new Float32Array(count * 4);
  let k = 0;
  for (let i = 0; i < count; i++) {
    while (k < fine - 1 && lengths[k + 1]! < i * step) k++;
    const x = at(k + clamp((i * step - lengths[k]!) / (lengths[k + 1]! - lengths[k]!)));
    const slope = (y(x + 0.004) - y(x - 0.004)) / 0.008;
    const size = Math.hypot(1, slope);
    points.set([x, y(x), 1 / size, slope / size], i * 4);
  }
  return {
    points,
    step,
    length,
    distance: (x) => lengths[Math.round(clamp((x - from) / (to - from)) * fine)]!,
  };
}

/** The drum under the light, in the same units. The paper bends over its upper side. */
export const DRUM = { y: -0.2, radius: 0.5 } as const;
/** Distance from the middle of the drum to the two pairs of rollers that hold the paper down. */
export const NIP = 0.72;

/** Where the four stations stand: in the middle of the four columns of the page above them. */
export const columnsOf = (half: number): [number, number, number, number] => [
  -0.75 * half,
  -0.25 * half,
  0.25 * half,
  0.75 * half,
];

const smoothMax = (a: number, b: number, soft: number): number => {
  const h = Math.max(soft - Math.abs(a - b), 0) / soft;
  return Math.max(a, b) + h * h * soft * 0.25;
};

/** `half` is half the width of the press. */
export function buildTrack(half: number): Track {
  const [tray, drum, out, counter] = columnsOf(half);
  const step = (out + counter) / 2;
  const y = (x: number): number => {
    const way =
      0.24 * smoothstep(drum - NIP, tray - 0.5, x) -
      0.2 * smoothstep(drum + NIP, out - 0.1, x) -
      0.16 * smoothstep(step - 0.3, step + 0.3, x);
    const d = x - drum;
    const dome = Math.abs(d) < DRUM.radius ? DRUM.y + Math.sqrt(DRUM.radius ** 2 - d * d) : -1;
    return smoothMax(way, dome, 0.16);
  };
  const count = 144;
  const { points, step: apart, length, distance } = sample(y, -half - 2.4, half + 2.4, count);
  return {
    points,
    count,
    step: apart,
    length,
    stations: {
      tray: distance(tray),
      lamp: distance(drum),
      out: distance(out),
      counter: distance(counter),
    },
  };
}

type Way = 'free' | 'order';
/** Seconds that the whole order needs to go through. */
const PRINT_TIME = 4.4;
const APART = SHEET.length + 0.1;

export interface Situation {
  status: Status | null;
  /** Sheets that are shown, at most `MOST_SHEETS`. */
  sheets: number;
  /** 0 to 1, how far the press has been scrolled through the window. */
  scroll: number;
  /** Reduced motion: every sheet is where it belongs at once. */
  calm: boolean;
}

/**
 * Moves the sheets. Without an order they run with the visitor's scrolling. With one they wait in the tray, are drawn
 * under the light one after the other, and end on the counter. The way is a loop that is closed outside the window, so
 * whatever leaves on the right comes back blank on the left.
 */
export class Run {
  /** Distance along the way, still counting on after a full round. */
  readonly at = new Float32Array(MOST_SHEETS);
  private readonly rounds = new Float32Array(MOST_SHEETS);
  private way: Way | null = null;
  private status: Status | null = null;
  private since = 0;
  private sheets = 0;
  /** How much paper the rollers have pulled so far. */
  pulled = 0;

  constructor(public track: Track) {}

  private goal(i: number, { status, sheets, scroll }: Situation): number {
    const { stations, length } = this.track;
    if (status === null)
      return length * (0.5 + (scroll - 0.5) * 1.1) + ((sheets - 1) / 2 - i) * (length / MOST_SHEETS);
    if (status === 'cancelled') return 0;
    if (status === 'pending') return stations.tray;
    return status === 'collected' ? stations.counter : stations.out;
  }

  /** Returns whether anything is still on its way. */
  step(dt: number, now: Situation): boolean {
    const { length, stations } = this.track;
    const way: Way = now.status === null ? 'free' : 'order';
    if (now.status !== this.status) this.since = 0;
    else this.since += dt;
    this.status = now.status;
    if (way !== this.way) {
      /* Forward only: a press has no reverse gear. */
      for (let i = 0; i < MOST_SHEETS; i++)
        this.rounds[i] = this.way === null ? 0 : Math.ceil((this.at[i]! - 0.4 - this.goal(i, now)) / length);
      this.way = way;
    }

    const speed = (stations.out - stations.tray + (now.sheets - 1) * APART) / PRINT_TIME;
    let moving = false;
    let pull = 0;
    for (let i = 0; i < MOST_SHEETS; i++) {
      const goal = this.goal(i, now) + this.rounds[i]! * length;
      const before = this.at[i]!;
      let next = goal;
      if (!now.calm && i < Math.min(now.sheets, this.sheets || now.sheets)) {
        if (now.status === 'printing') {
          const released = this.since > (i * APART) / speed;
          next = released ? Math.min(goal, before + speed * dt) : before;
        } else {
          const limit = (now.status === null ? 14 : 8) * dt;
          next = before + clamp(damp(before, goal, now.status === null ? 11 : 6, dt) - before, -limit, limit);
        }
        if (Math.abs(goal - next) > 0.002) moving = true;
        else next = goal;
        if (Math.abs(next - before) > Math.abs(pull)) pull = next - before;
      }
      this.at[i] = next;
    }
    this.sheets = now.sheets;
    this.pulled += pull;
    return moving;
  }

  /** Where a sheet is drawn: the distance on this round. */
  shown(i: number): number {
    const { length } = this.track;
    const at = this.at[i]! % length;
    return at < 0 ? at + length : at;
  }

  /** Height of a sheet in its pile, counted in sheets. The first one lies on top of the tray and at the bottom later. */
  lift(i: number, sheets: number): number {
    const { stations } = this.track;
    const at = this.shown(i);
    const waiting = 1 - smoothstep(0.1, 0.9, Math.abs(at - stations.tray));
    const done = smoothstep(stations.out - 0.9, stations.out - 0.1, at);
    return (sheets - 1 - i) * waiting + i * done;
  }
}
