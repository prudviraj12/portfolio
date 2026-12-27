import { useEffect, type RefObject } from 'react';
import { clamp } from '@/lib/math';
import { stageLoop } from '@/stage/hooks';
import { volume } from './volume';

/** Movement in pixels below which a touch is a tap. */
const TAP = 7;
/** Size of a corner that can be lifted, in page heights. */
const CORNER = 0.17;

interface Options {
  /** False while the book is closed, or drawn without live 3D. */
  active: boolean;
  /** A single page fills the window, so the left one lies outside of it. */
  single: boolean;
  onTurn: (spread: number) => void;
}

/**
 * Lets the visitor turn the pages by hand: pull a page over, throw it, or tap the outer edge. `page` is the right page
 * of the open book, its left edge is the spine. Links and buttons on the paper keep working.
 */
export function useHand(
  book: RefObject<HTMLElement | null>,
  page: RefObject<HTMLElement | null>,
  options: Options,
) {
  const { active, single, onTurn } = options;
  useEffect(() => {
    const element = book.current;
    if (!element || !active) return;
    const { leaves } = volume;
    let start: { id: number; px: number; py: number; x: number; y: number } | null = null;
    let last = 0;

    const place = (event: PointerEvent): { x: number; y: number } => {
      const box = page.current!.getBoundingClientRect();
      return {
        x: (event.clientX - box.left) / box.height,
        y: (box.top + box.height / 2 - event.clientY) / box.height,
      };
    };
    const free = (event: PointerEvent): boolean => !(event.target as Element).closest('a, button');
    const pull = (event: PointerEvent): void => {
      const { x, y } = place(event);
      const now = event.timeStamp;
      const at = !single
        ? x
        : /* One page is not wide enough for the whole way, so the sheet moves further than the finger. */
          event.clientX < start!.px || leaves.held === 'right'
          ? start!.x + (x - start!.x) * 1.5
          : -leaves.width + (x - start!.x) * 1.9;
      if (!leaves.held) {
        const from = single
          ? event.clientX < start!.px
            ? 'right'
            : 'left'
          : start!.x > 0
            ? 'right'
            : 'left';
        if (!leaves.grab(from, single && from === 'left' ? -leaves.width : start!.x, start!.y)) {
          start = null;
          return;
        }
        element.dataset.held = '';
      }
      leaves.drag(at, y, (now - last) / 1000);
      last = now;
      stageLoop.poke();
    };

    const down = (event: PointerEvent): void => {
      if (!event.isPrimary || event.button !== 0 || !free(event)) return;
      const { x, y } = place(event);
      start = { id: event.pointerId, px: event.clientX, py: event.clientY, x, y };
      last = event.timeStamp;
    };
    const move = (event: PointerEvent): void => {
      if (start?.id === event.pointerId) {
        const [dx, dy] = [event.clientX - start.px, event.clientY - start.py];
        if (!leaves.held && (Math.abs(dx) < TAP || Math.abs(dx) < Math.abs(dy))) return;
        if (!leaves.held) element.setPointerCapture(event.pointerId);
        pull(event);
        return;
      }
      if (event.pointerType === 'touch') return;
      const { x, y } = place(event);
      const near = Math.abs(x) > leaves.width - CORNER && Math.abs(y) > 0.5 - CORNER;
      leaves.peek(near && free(event) ? (x > 0 ? 'right' : 'left') : null, y < 0 ? 1 : -1);
      element.dataset.edge = Math.abs(x) > leaves.width * 0.7 && free(event) ? '' : 'no';
      if (leaves.busy) stageLoop.poke();
    };
    const up = (event: PointerEvent): void => {
      if (start?.id !== event.pointerId) return;
      if (leaves.held) {
        const before = leaves.spread;
        const next = leaves.release((event.timeStamp - last) / 1000);
        if (next !== before) onTurn(next);
        stageLoop.poke();
      } else if (
        event.type === 'pointerup' &&
        Math.hypot(event.clientX - start.px, event.clientY - start.py) < TAP &&
        Math.abs(start.x) > leaves.width * 0.7
      )
        onTurn(clamp(leaves.spread + (start.x > 0 ? 1 : -1), 0, leaves.count - 3));
      start = null;
      delete element.dataset.held;
    };
    const leave = (): void => {
      leaves.peek(null);
      if (leaves.busy) stageLoop.poke();
    };

    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
    element.addEventListener('pointerleave', leave);
    return () => {
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
      element.removeEventListener('pointerleave', leave);
      if (leaves.held) leaves.release();
      leaves.peek(null);
    };
  }, [book, page, active, single, onTurn]);
}
