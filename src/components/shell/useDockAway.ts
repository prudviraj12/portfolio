import { useEffect, type RefObject } from 'react';

/** Pixels from the lower edge of the window in which the pointer calls the dock back. */
const NEAR = 96;
/** The dock came back over the text because the visitor scrolled up. It leaves again if they keep reading. */
const LINGER = 2400;

export interface DockSight {
  /** Position, page height and window height in pixels. */
  y: number;
  page: number;
  window: number;
}

/** Places where the dock has room of its own: the opening of a page, its end, and pages that hardly scroll. */
export function dockHasRoom({ y, page, window }: DockSight): boolean {
  const rest = page - window - y;
  return page - window < window * 0.35 || y < Math.min(120, window * 0.14) || rest < 48;
}

/**
 * Keeps the dock out of the way of the text. It leaves while the visitor scrolls down, and returns when they scroll up,
 * when the pointer comes near the lower edge, when it receives keyboard focus and wherever it has room of its own.
 * Writes an attribute instead of state, so scrolling never renders anything.
 */
export function useDockAway(dock: RefObject<HTMLElement | null>, path: string): void {
  useEffect(() => {
    const node = dock.current;
    if (!node) return;
    let last = window.scrollY;
    let turned = last;
    let timer: number | undefined;
    let near = false;
    let height = document.documentElement.scrollHeight;

    const show = (on: boolean): void => {
      if (on) delete node.dataset.away;
      else node.dataset.away = '';
    };
    const roomy = (): boolean => dockHasRoom({ y: window.scrollY, page: height, window: window.innerHeight });
    const mayLeave = (): boolean =>
      !near && !roomy() && !node.contains(document.activeElement?.closest(':focus-visible') ?? null);
    const leaveLater = (): void => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (mayLeave()) show(false);
      }, LINGER);
    };
    const scroll = (): void => {
      const y = window.scrollY;
      const down = y > last;
      /* Count from the last change of direction, so that a trembling finger decides nothing. */
      if (down !== last > turned) turned = last;
      last = y;
      if (roomy()) {
        window.clearTimeout(timer);
        show(true);
      } else if (y - turned > 14 && mayLeave()) show(false);
      else if (turned - y > 40) {
        show(true);
        leaveLater();
      }
    };
    const move = (event: PointerEvent): void => {
      if (event.pointerType === 'touch') return;
      const now = event.clientY > window.innerHeight - NEAR;
      if (now === near) return;
      near = now;
      if (near) {
        window.clearTimeout(timer);
        show(true);
      } else leaveLater();
    };
    const focus = (): void => {
      if (node.matches(':has(:focus-visible)')) show(true);
    };
    /* The page may still grow while pictures and simulations arrive. */
    const sizes = new ResizeObserver(() => {
      height = document.documentElement.scrollHeight;
      if (roomy()) show(true);
    });
    sizes.observe(document.body);
    show(true);
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('pointermove', move, { passive: true });
    node.addEventListener('focusin', focus);
    node.addEventListener('focusout', leaveLater);
    return () => {
      window.clearTimeout(timer);
      sizes.disconnect();
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('pointermove', move);
      node.removeEventListener('focusin', focus);
      node.removeEventListener('focusout', leaveLater);
    };
  }, [dock, path]);
}
