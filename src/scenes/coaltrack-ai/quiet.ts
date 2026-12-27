import type { Vector4 } from 'three';
import { damp } from '@/lib/math';
import { QUIETS } from './noise';

interface Slot {
  element: HTMLElement | null;
  amount: number;
}

/**
 * Finds the texts that are in the window, so that the place can step back behind them. Positions are only measured when
 * the page was scrolled or changed its size. A text enters and leaves its slot softly.
 */
export function createQuiet() {
  const slots: Slot[] = Array.from({ length: QUIETS }, () => ({ element: null, amount: 0 }));
  let texts: HTMLElement[] = [];
  let wanted: { element: HTMLElement; said: number; rect: DOMRect }[] = [];
  let seen = '';
  return {
    update(
      places: Vector4[],
      said: number[],
      width: number,
      height: number,
      dt: number,
      stale: boolean,
    ): void {
      const now = `${window.scrollY} ${width} ${height}`;
      if (stale || texts.length === 0) texts = [...document.querySelectorAll<HTMLElement>('[data-quiet]')];
      if (stale || now !== seen) {
        seen = now;
        wanted = texts
          .map((element) => ({
            element,
            said: Number(element.dataset.said ?? 1),
            rect: element.getBoundingClientRect(),
          }))
          .filter(({ rect, said: loud }) => loud > 0.01 && rect.bottom > -60 && rect.top < height + 60)
          .sort((a, b) => visible(b.rect, height) - visible(a.rect, height))
          .slice(0, QUIETS);
      }
      slots.forEach((slot, i) => {
        let here = wanted.find(({ element }) => element === slot.element);
        if (!here && slot.amount < 0.02) {
          here = wanted.find(({ element }) => !slots.some((other) => other.element === element));
          slot.element = here?.element ?? null;
          slot.amount = 0;
        }
        slot.amount = here ? damp(slot.amount, here.said, 9, dt) : damp(slot.amount, 0, 9, dt);
        said[i] = slot.amount;
        const rect = here?.rect;
        if (rect)
          places[i]!.set(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
            rect.width / 2,
            rect.height / 2,
          );
      });
    },
  };
}
const visible = (rect: DOMRect, height: number): number =>
  Math.max(0, Math.min(rect.bottom, height) - Math.max(rect.top, 0)) * rect.width;
