/** One heartbeat as a monitor draws it: P, QRS and T, for a position between 0 and 1. */
export function wave(position: number): number {
  const p = position - Math.floor(position);
  const bump = (centre: number, width: number): number => Math.exp(-(((p - centre) / width) ** 2));
  return (
    0.105 * bump(0.15, 0.03) -
    0.13 * bump(0.262, 0.009) +
    bump(0.286, 0.0115) -
    0.3 * bump(0.312, 0.0115) +
    0.235 * bump(0.53, 0.046)
  );
}

/** The same curve as a drawing: five beats on 1000 units, one unit high, the line at zero. */
export const monitorLine = (beats = 5): string => {
  const points: string[] = [];
  for (let i = 0; i <= beats * 110; i++)
    points.push(`${((i / (beats * 110)) * 1000).toFixed(1)} ${(-wave(i / 110)).toFixed(3)}`);
  return `M${points.join('L')}`;
};

/** Shapes drawn on the 1000 by 120 strip. The four stops sit at these positions, in even columns. */
const STOPS = [125, 375, 625, 875] as const;
const BASE = 78;

const beat = (x: number, height: number): string =>
  `L${x - 62} ${BASE}q9 ${-height * 0.26} 18 0L${x - 20} ${BASE}L${x - 13} ${BASE + height * 0.12}L${x} ${BASE - height}L${x + 13} ${BASE + height * 0.34}L${x + 22} ${BASE}L${x + 40} ${BASE}q15 ${-height * 0.5} 30 0`;

/**
 * The strip shows who decided: the large beat sits at the stop where the level came from. A stretch the
 * system skipped on purpose is dotted instead of drawn.
 */
export function traceFor(by: 'rules' | 'model' | 'abstained'): { drawn: string; skipped: string | null } {
  const start = `M0 ${BASE}${beat(STOPS[0], 16)}`;
  if (by === 'rules') {
    return {
      drawn: `${start}${beat(STOPS[1], 64)}L490 ${BASE}M770 ${BASE}${beat(STOPS[3], 12)}L1000 ${BASE}`,
      skipped: `M490 ${BASE}L770 ${BASE}`,
    };
  }
  if (by === 'model') {
    return {
      drawn: `${start}${beat(STOPS[1], 12)}${beat(STOPS[2], 58)}${beat(STOPS[3], 12)}L1000 ${BASE}`,
      skipped: null,
    };
  }
  return { drawn: `${start}${beat(STOPS[1], 12)}${beat(STOPS[3], 58)}L1000 ${BASE}`, skipped: null };
}

/** One beat in a field of 100 by 60 with the line at 46. Short on purpose: the evaluation draws 85 of them. */
export function beatPath(height: number): string {
  const n = (share: number): string => (height * share).toFixed(1);
  return `M0 46H14q6 -${n(0.24)} 12 0H40l3 ${n(0.1)}L50 ${(46 - height).toFixed(1)}l5 ${n(1.26)}L59 46H66q8 -${n(0.42)} 16 0H100`;
}

/** The last beat of the page, stretched so that its three waves stand over three columns. */
export function lastBeat(position: number): number {
  const stops = [
    [0, 0],
    [0.09, 0.15],
    [0.42, 0.286],
    [0.75, 0.53],
    [1, 1],
  ] as const;
  const next = Math.max(
    1,
    stops.findIndex(([x]) => x >= position),
  );
  const [ax, ay] = stops[next - 1]!;
  const [bx, by] = stops[next]!;
  const at = ay + ((position - ax) / (bx - ax)) * (by - ay);
  /* The two soft waves are raised a little, or they would be lost next to the tall one. */
  const soft = at < 0.22 || at > 0.36 ? 1.7 : 1;
  return wave(at) * soft;
}
