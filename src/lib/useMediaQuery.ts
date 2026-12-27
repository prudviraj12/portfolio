'use client';

import { useCallback, useSyncExternalStore } from 'react';

/** Follows a media query. Renders as false on the server, so the first paint uses the wide layout's props. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', notify);
      return () => list.removeEventListener('change', notify);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Same width as the `47.99rem` breakpoint in the style sheets. */
export const NARROW = '(max-width: 47.99rem)';
/** Same width as the `63.99rem` breakpoint in the style sheets. */
export const COMPACT = '(max-width: 63.99rem)';
