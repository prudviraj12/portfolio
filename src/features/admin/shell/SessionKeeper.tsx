'use client';

import { useEffect } from 'react';
import { adminApi } from '../ui';

/** Coming back to the tab sooner than this is not worth a request. */
const PAUSE_MS = 10 * 60_000;

/**
 * Asks for the session when the dashboard opens and when its tab is looked at again. The answer renews a session
 * that is in use, which pages cannot do because they cannot set cookies. When the session is over, the owner
 * finds out now and not at the next save.
 */
export function SessionKeeper() {
  useEffect(() => {
    let lastAsked = Number.NEGATIVE_INFINITY;
    const ask = (): void => {
      const now = Date.now();
      if (document.visibilityState !== 'visible' || now - lastAsked < PAUSE_MS) return;
      lastAsked = now;
      /* `adminApi` deals with an ended session. Any other problem shows up where it matters. */
      adminApi.get('/session').catch(() => undefined);
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => document.removeEventListener('visibilitychange', ask);
  }, []);
  return null;
}
