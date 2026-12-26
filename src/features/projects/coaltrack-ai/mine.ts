/**
 * An invented mine, measured in metres. The page places its buttons and the scene draws its rock from the same
 * numbers, so both always agree. Depth grows downwards, the surface is at zero.
 */
export interface Level {
  name: string;
  depth: number;
  from: number;
  to: number;
}
export interface Area {
  id: string;
  name: string;
  level: number;
  x: number;
}

export const SHAFT = 70;
export const DEEPEST = 214;
/** Half the height of a tunnel. */
export const TUNNEL = 7;

const LEVELS: readonly Level[] = [
  { name: 'Level 1', depth: 50, from: 70, to: 236 },
  { name: 'Level 2', depth: 100, from: 14, to: 290 },
  { name: 'Level 3', depth: 150, from: 70, to: 300 },
  { name: 'Level 4', depth: 200, from: 70, to: 256 },
];
const AREAS: readonly Area[] = [
  { id: 'station', name: 'Shaft station', level: 0, x: 104 },
  { id: 'workshop', name: 'Workshop', level: 0, x: 214 },
  { id: 'pump', name: 'Pump room', level: 1, x: 32 },
  { id: 'haul', name: 'Haul road', level: 1, x: 196 },
  { id: 'conveyor', name: 'Conveyor', level: 2, x: 136 },
  { id: 'seam', name: 'East seam', level: 2, x: 262 },
  { id: 'face', name: 'Deep face', level: 3, x: 216 },
];

export interface Mine {
  levels: readonly Level[];
  areas: readonly Area[];
  /** What has to fit when the whole mine is shown. */
  left: number;
  right: number;
  top: number;
  bottom: number;
}
/** On phones the tunnels are shorter. Everything else keeps its size, so nothing is squeezed. */
export function mineFor(narrow: boolean): Mine {
  const k = narrow ? 0.56 : 1;
  const near = (x: number): number => SHAFT + (x - SHAFT) * k;
  return {
    levels: LEVELS.map((level) => ({ ...level, from: near(level.from), to: near(level.to) })),
    areas: AREAS.map((area) => ({ ...area, x: near(area.x) })),
    left: near(14) - 8,
    right: near(300) + 8,
    top: -44,
    bottom: 222,
  };
}

/** Which metres are in the middle of the window, and how many pixels one of them takes. */
export interface View {
  x: number;
  y: number;
  scale: number;
}
export const toWindow = (
  view: View,
  x: number,
  depth: number,
  width: number,
  height: number,
): { x: number; y: number } => ({
  x: (x - view.x) * view.scale + width / 2,
  y: (depth - view.y) * view.scale + height / 2,
});

/** Riding down beside the shaft. `t` runs from the headframe to the deepest level. */
export function rideView(t: number, width: number, height: number): View {
  const scale = Math.max(width / 158, height / 118);
  /* The shaft stands in the left third of a wide window and near the left edge of a narrow one. */
  const at = width > height ? 0.3 : 0.24;
  return { x: SHAFT + ((0.5 - at) * width) / scale, y: -9 + t * 208, scale };
}

/** The whole mine inside a rectangle of the window. */
export function wholeView(
  mine: Mine,
  box: { left: number; top: number; width: number; height: number },
  width: number,
  height: number,
): View {
  const scale = Math.min(box.width / (mine.right - mine.left), box.height / (mine.bottom - mine.top));
  const middle = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  return {
    x: (mine.left + mine.right) / 2 - (middle.x - width / 2) / scale,
    y: (mine.top + mine.bottom) / 2 - (middle.y - height / 2) / scale,
    scale,
  };
}
/** So close to the lowest level that its walls are outside of the window. */
export function insideView(mine: Mine, width: number, height: number): View {
  const level = mine.levels[mine.levels.length - 1]!;
  const scale = Math.max(height / (TUNNEL * 1.5), width / ((level.to - level.from) * 0.3));
  return { x: level.from + (level.to - level.from) * 0.52, y: level.depth, scale };
}
export const between = (a: View, b: View, t: number): View => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  /* Even for the eye. */
  scale: a.scale * (b.scale / a.scale) ** t,
});
