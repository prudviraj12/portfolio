'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ConfirmDialog, hasUnsavedChanges } from '../ui';

/** The address a click would open in this tab, or null when it leaves the page alone. */
function destinationOf(event: MouseEvent): string | null {
  const plain = event.button === 0 && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
  if (
    !plain ||
    event.defaultPrevented ||
    !link ||
    link.target === '_blank' ||
    link.hasAttribute('download')
  ) {
    return null;
  }
  const { origin, pathname, search, hash } = new URL(link.href);
  const here = window.location;
  if (origin !== here.origin || (pathname === here.pathname && search === here.search)) return null;
  return pathname + search + hash;
}

/**
 * Asks before a link replaces a page with unsaved text. It listens for every link of the dashboard, so no
 * page has to think about it beyond calling `useUnsavedChanges`.
 */
export function LeaveGuard() {
  const router = useRouter();
  const [destination, setDestination] = useState<string | null>(null);

  useEffect(() => {
    const onClick = (event: MouseEvent): void => {
      if (!hasUnsavedChanges()) return;
      const target = destinationOf(event);
      if (target === null) return;
      event.preventDefault();
      setDestination(target);
    };
    /* While the click travels down, before the link itself sees it. */
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  return (
    <ConfirmDialog
      open={destination !== null}
      onClose={() => setDestination(null)}
      title="Leave without saving?"
      confirmLabel="Discard and leave"
      cancelLabel="Stay on this page"
      onConfirm={() => {
        if (destination !== null) router.push(destination);
      }}
    >
      <p>Some changes on this page have not been saved. Leaving discards them.</p>
    </ConfirmDialog>
  );
}
