import { clamp, lerp, smoothstep } from '@/lib/math';

/**
 * The way from Level 4 down to the water, measured in metres along the floor. Like the rest of the mine it is invented.
 * The scene builds its tunnel from these numbers and the page writes its depths from them.
 */
export const START_DEPTH = 200;
/** Distance between two arches, and between two lamps. */
export const BAY = 1.4;
export const LAMP_GAP = BAY * 4;
export const LAMPS = 12;
/** How fast it goes down, and between which metres the floor becomes level. */
export const SLOPE = 0.35;
export const LEVELLING: readonly [number, number] = [34, 46];
/** The water stands this high over the deepest floor. */
export const WATER = 0.45;
/** Eyes of somebody who walks here. */
export const EYE = 1.62;

/** Metres below the start of the drift. */
export function fall(s: number): number {
  const [from, to] = LEVELLING;
  const t = clamp((s - from) / (to - from));
  return SLOPE * (Math.min(s, from) + (to - from) * (t - (t * t) / 2));
}
export const BOTTOM = fall(LEVELLING[1]);
/** The drift does not run straight, so its end stays hidden. */
export const bend = (s: number): number => 2.2 * Math.sin(s * 0.075 + 0.3);
/** Where the floor goes under water. */
export const SHORE = (() => {
  let s = LEVELLING[0];
  while (fall(s) < BOTTOM - WATER) s += 0.05;
  return s;
})();

/** Where the visitor stands while a part of the page is in the middle of the window, and where they look. */
export interface Stand {
  /** Metres walked. */
  s: number;
  /** Where in the window the end of the drift is, -1 to 1. Leaves room for the text on the other side. */
  x: number;
  y: number;
}
export const STANDS = {
  desk: { s: 0.2, x: 0, y: 0 },
  record: { s: 4.4, x: 0.34, y: 0.02 },
  way: { s: 13.6, x: 0.05, y: 0.1 },
  honest: { s: 23.6, x: -0.34, y: 0.06 },
  lessons: { s: 33.5, x: 0.2, y: 0.16 },
  end: { s: 39.5, x: 0.02, y: 0.24 },
} satisfies Record<string, Stand>;
export type StandName = keyof typeof STANDS;

/** Walks from one part of the page to the next. `at` is where the middle of each part is on the page, in pixels. */
export function standAt(at: number, marks: readonly { at: number; stand: Stand }[]): Stand {
  const first = marks[0]!;
  let before = first;
  for (const mark of marks) {
    if (mark.at >= at) {
      if (mark === before) break;
      const t = (at - before.at) / Math.max(mark.at - before.at, 1);
      const soft = smoothstep(0, 1, t);
      return {
        s: lerp(before.stand.s, mark.stand.s, t),
        x: lerp(before.stand.x, mark.stand.x, soft),
        y: lerp(before.stand.y, mark.stand.y, soft),
      };
    }
    before = mark;
  }
  return before.stand;
}

/** Two lamps halfway down are dead, so that for a while only the visitor's own lamp is left. */
export const DEAD: readonly number[] = [4, 5];

/** Light of a lamp near a reading, linear. Amber while all is well, then deeper and stronger, red at the top. */
export function lampLight(heat: number): [number, number, number] {
  const warm = smoothstep(0.25, 0.6, heat);
  const high = smoothstep(0.58, 0.66, heat);
  const critical = smoothstep(0.76, 0.86, heat);
  const gain = 1 + warm * 0.25 + high * 0.55 + critical * 0.35;
  return [
    gain,
    gain * lerp(lerp(lerp(0.66, 0.56, warm), 0.3, high), 0.085, critical),
    gain * lerp(lerp(lerp(0.33, 0.2, warm), 0.035, high), 0.045, critical),
  ];
}
