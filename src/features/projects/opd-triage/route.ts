import { wave } from './trace';

/**
 * The line that runs through the page, as plain geometry: x, y pairs in CSS pixels. The page measures where it has to
 * pass, the scene draws it, and without live 3D a drawing does. Nothing here knows about any of them.
 */
export interface Corner {
  x: number;
  y: number;
  /** A heartbeat on the way to the next corner: its middle and length in pixels along the way, and its height. */
  beat?: { at: number; length: number; height: number };
}

const GRAIN = 5;
/** Beats need more points than the way between them. */
const FINE_GRAIN = 1.5;

/** Straight ways with round corners, and beats that swing to the left of the direction of travel. */
export function wayThrough(corners: readonly Corner[], radius = 22): number[] {
  const points: number[] = [];
  corners.slice(0, -1).forEach((from, i) => {
    const to = corners[i + 1]!;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    /* While a page is being taken down its measures can be missing. A length that is no number would never end. */
    if (!(length >= 1 && length < Infinity)) return;
    const dx = (to.x - from.x) / length;
    const dy = (to.y - from.y) / length;
    const next = corners[i + 2];
    const begin = i === 0 ? 0 : Math.min(radius, length / 2);
    const end = next ? length - Math.min(radius, length / 2) : length;
    const { beat } = from;
    for (let s = begin; ;) {
      const near = beat ? Math.abs(s - beat.at) < beat.length / 2 : false;
      const lift = near ? wave((s - beat!.at) / beat!.length + 0.5) * beat!.height : 0;
      points.push(from.x + dx * s + dy * lift, from.y + dy * s - dx * lift);
      if (s >= end) break;
      s = Math.min(end, s + (near ? FINE_GRAIN : GRAIN));
    }
    if (!next) return;
    const after = Math.hypot(next.x - to.x, next.y - to.y);
    if (!(after >= 1 && after < Infinity)) return;
    const r = Math.min(radius, length / 2);
    const out = Math.min(radius, after / 2);
    const [ax, ay] = [to.x - dx * r, to.y - dy * r];
    const [bx, by] = [to.x + ((next.x - to.x) / after) * out, to.y + ((next.y - to.y) / after) * out];
    for (let k = 1; k < 12; k++) {
      const t = k / 12;
      const u = 1 - t;
      points.push(u * u * ax + 2 * u * t * to.x + t * t * bx, u * u * ay + 2 * u * t * to.y + t * t * by);
    }
  });
  return points;
}

/**
 * The height at which the writing edge has to be for each point to appear. It never goes back, and it moves on while
 * the line runs sideways, so a level stretch is written in time and not all at once.
 */
export function writtenAt(points: readonly number[], sideways = 0.24): number[] {
  const when: number[] = [];
  let now = points[1] ?? 0;
  for (let i = 0; i < points.length; i += 2) {
    const step = i === 0 ? 0 : Math.abs(points[i]! - points[i - 2]!);
    now = Math.max(now + step * sideways, points[i + 1]!);
    when.push(now);
  }
  return when;
}

/** The way around one or more stops: leaves the rail at `from`, swings out by `bow` and comes back at `to`. */
export function detour(
  rail: number,
  from: number,
  to: number,
  bow: number,
  t: number,
): [x: number, y: number] {
  const reach = to - from;
  const u = 1 - t;
  const out = rail - bow * (4 / 3);
  return [
    u * u * u * rail + 3 * u * u * t * out + 3 * u * t * t * out + t * t * t * rail,
    u * u * u * from +
      3 * u * u * t * (from + reach * 0.1) +
      3 * u * t * t * (to - reach * 0.1) +
      t * t * t * to,
  ];
}

export const detourPoints = (rail: number, from: number, to: number, bow: number, steps = 64): number[] =>
  Array.from({ length: steps + 1 }, (_, i) => detour(rail, from, to, bow, i / steps)).flat();

export const toPath = (points: readonly number[]): string => {
  const parts: string[] = [];
  for (let i = 0; i < points.length; i += 2)
    parts.push(`${points[i]!.toFixed(1)} ${points[i + 1]!.toFixed(1)}`);
  return `M${parts.join('L')}`;
};

/** Running length at every point. */
export function lengths(points: readonly number[]): number[] {
  const run = [0];
  for (let i = 2; i < points.length; i += 2)
    run.push(run.at(-1)! + Math.hypot(points[i]! - points[i - 2]!, points[i + 1]! - points[i - 1]!));
  return run;
}

/** Position on a line after a share of its length. `run` comes from `lengths`. */
export function along(
  points: readonly number[],
  run: readonly number[],
  share: number,
): [x: number, y: number] {
  const wanted = Math.min(1, Math.max(0, share)) * run.at(-1)!;
  let low = 0;
  let high = run.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (run[middle]! <= wanted) low = middle;
    else high = middle;
  }
  const gap = run[high]! - run[low]!;
  const t = gap > 0 ? (wanted - run[low]!) / gap : 0;
  const [ax, ay, bx, by] = [points[low * 2]!, points[low * 2 + 1]!, points[high * 2]!, points[high * 2 + 1]!];
  return [ax + (bx - ax) * t, ay + (by - ay) * t];
}

/** Where a visit is on its way through the system, from the first stop to its place in the queue. */
export interface Rail {
  x: number;
  /** Heights of the five stops. */
  stops: readonly number[];
  /** Height at which the visit comes to rest behind the last stop. */
  rest: number;
}
export type VisitKind = 'clear' | 'unclear' | 'critical';
export const VISIT_ORDER = ['clear', 'unclear', 'critical'] as const satisfies readonly VisitKind[];

/** Which stops a visit goes around, and how far. */
export const DETOURS = {
  critical: { from: 1, to: 3 },
  unclear: { from: 2, to: 3 },
} as const;

export function visitPath(kind: VisitKind, rail: Rail, bow: number): number[] {
  const top = rail.stops[0]! - 26;
  if (kind === 'clear') return [rail.x, top, rail.x, rail.rest];
  const { from, to } = DETOURS[kind];
  return [
    rail.x,
    top,
    rail.x,
    rail.stops[from]!,
    ...detourPoints(rail.x, rail.stops[from]!, rail.stops[to]!, bow).slice(2),
    rail.x,
    rail.rest,
  ];
}
