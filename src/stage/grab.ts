import { stage } from './runtime/stage';

/**
 * Lets the visitor take hold of the metal inside `element`, turn it and let go. Works with a mouse, a pen and a finger;
 * a finger moving up or down still scrolls the page (`touch-action` in the style of the element).
 */
export function watchGrab(element: HTMLElement): () => void {
  let holder: number | null = null;
  let x = 0;
  let y = 0;
  let at = 0;
  let travelled = 0;
  let since = 0;

  const down = (event: PointerEvent): void => {
    if (holder !== null || event.button !== 0) return;
    holder = event.pointerId;
    /* From here on nothing else on the page reacts to this pointer, for example the dock when it passes over it. */
    element.setPointerCapture(holder);
    [x, y, at, since, travelled] = [event.clientX, event.clientY, event.timeStamp, event.timeStamp, 0];
    element.dataset.held = '';
    stage.hold(true);
  };
  const move = (event: PointerEvent): void => {
    if (event.pointerId !== holder) return;
    const dx = event.clientX - x;
    const dy = event.clientY - y;
    if (dx === 0 && dy === 0) return;
    stage.turn(dx, dy, (event.timeStamp - at) / 1000);
    travelled += Math.hypot(dx, dy);
    [x, y, at] = [event.clientX, event.clientY, event.timeStamp];
  };
  const release = (event: PointerEvent): void => {
    if (event.pointerId !== holder) return;
    holder = null;
    delete element.dataset.held;
    stage.hold(false);
    /* A tap rather than a turn: the metal answers with a wave. */
    if (event.type === 'pointerup' && travelled < 6 && event.timeStamp - since < 350) stage.ripple();
  };
  const split = (): void => stage.split();

  element.addEventListener('pointerdown', down);
  element.addEventListener('pointermove', move);
  element.addEventListener('pointerup', release);
  element.addEventListener('pointercancel', release);
  element.addEventListener('dblclick', split);
  return () => {
    if (holder !== null) stage.hold(false);
    element.removeEventListener('pointerdown', down);
    element.removeEventListener('pointermove', move);
    element.removeEventListener('pointerup', release);
    element.removeEventListener('pointercancel', release);
    element.removeEventListener('dblclick', split);
  };
}
