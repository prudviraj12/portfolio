import { useEffect, type RefObject } from 'react';

/**
 * Marks an element with `data-seen="no"` until it comes into the window, then with `yes`. Nothing is marked before
 * scripts run, so without them everything simply is there.
 */
export function useSeen(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.dataset.seen = 'no';
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        node.dataset.seen = 'yes';
        watcher.disconnect();
      },
      { rootMargin: '0px 0px -18% 0px' },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [ref]);
}
