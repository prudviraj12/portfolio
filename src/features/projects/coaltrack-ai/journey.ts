import { clamp, easeInOutCubic, progressBetween } from '@/lib/math';
import { getProgress } from '@/stage/hooks';
import { between, insideView, rideView, wholeView, type Mine, type View } from './mine';

/** Until here the helmet comes closer. Then it is on the visitor's head and the ride begins. */
export const WORN = 0.225;

/** How far the visitor has gone from the drawing of the mine into its lowest level, 0 to 1. */
export const entered = (calm: boolean): number => {
  const value = getProgress('coal-enter');
  return calm ? Math.round(value) : value;
};

/** Where the camera is. Used by the scene for the rock and by the page for everything written on it. */
export function currentView(mine: Mine, calm: boolean, width: number, height: number): View {
  const box = document.querySelector('[data-mine]')?.getBoundingClientRect();
  const ride = rideView(
    easeInOutCubic(progressBetween(getProgress('coal-descent'), WORN + 0.04, 0.97)),
    width,
    height,
  );
  if (!box) return ride;
  const whole = wholeView(mine, box, width, height);
  if (calm) return whole;
  /* At the bottom the camera steps back until the whole mine stands in its place on the page. */
  const back = 1 - clamp(box.top / height);
  if (back <= 0) return ride;
  const into = entered(calm);
  if (into <= 0) return between(ride, whole, easeInOutCubic(back));
  /* And then it goes in. */
  return between(whole, insideView(mine, width, height), into * into * (3 - 2 * into));
}
