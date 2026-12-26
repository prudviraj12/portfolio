/** Rules of the formation that need neither a page nor a scene, so they can be tested. */

/** Places in the net of the cube: one on top, a row of four, one below. The row's third one is the middle. */
const TOP = 0;
const ROW = [1, 2, 3, 4] as const;
const MIDDLE = 3;
const BOTTOM = 5;
export const NET_PLACES = 6;

export type ArrowKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';
const ARROWS: readonly string[] = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
export const isArrowKey = (key: string): key is ArrowKey => ARROWS.includes(key);

/**
 * The project an arrow key leads to. Left and right follow the order of the projects and reach all of them. In the net,
 * up and down go to the face that really lies in that direction. As a single row they are the same as left and right.
 */
export function neighbourOf(index: number, key: ArrowKey, count: number, net: boolean): number {
  if (net && count === NET_PLACES && (key === 'ArrowUp' || key === 'ArrowDown')) {
    const up = key === 'ArrowUp';
    if ((ROW as readonly number[]).includes(index)) return up ? TOP : BOTTOM;
    if (index === TOP) return up ? BOTTOM : MIDDLE;
    return up ? MIDDLE : TOP;
  }
  const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
  return (index + step + count) % count;
}

/** Where a description waits: to the left when its project comes earlier, to the right when it comes later. */
export const sideOf = (index: number, current: number): -1 | 0 | 1 =>
  index === current ? 0 : index < current ? -1 : 1;

/**
 * How strongly the pointer pulls at a plate, as a vector towards it. Distances are in halves of the plate. Nothing in
 * its middle, strongest at the edge, and still noticeable for the plates next to it.
 */
export function pullOf(dx: number, dy: number): { x: number; y: number } {
  const share = 1 / (1 + 0.62 * (dx * dx + dy * dy));
  return { x: dx * share, y: dy * share };
}

/** Share of a box that is inside the window, for boxes that may leave it upwards or downwards. */
export function shareInView(top: number, height: number, view: number): number {
  if (height <= 0) return 0;
  return Math.max(0, Math.min(top + height, view) - Math.max(top, 0)) / height;
}

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const inWords = (count: number): string => NUMBERS[count] ?? String(count);
