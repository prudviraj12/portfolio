'use client';

import { useEffect } from 'react';

/** Every form on the page that holds text the server does not have yet. */
const forms = new Set<symbol>();
let leavingOnPurpose = false;

export const hasUnsavedChanges = (): boolean => forms.size > 0;

/** The owner has agreed to lose the text and the page is about to be replaced. The browser must not ask again. */
export function leaveOnPurpose(): void {
  leavingOnPurpose = true;
}

/**
 * Protects typed text. While `dirty` is true, closing the tab asks first, every link of the dashboard asks
 * first, and an ended session keeps the page open instead of replacing it.
 */
export function useUnsavedChanges(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return;
    const form = Symbol('unsaved form');
    const ask = (event: BeforeUnloadEvent): void => {
      if (!leavingOnPurpose) event.preventDefault();
    };
    forms.add(form);
    leavingOnPurpose = false;
    window.addEventListener('beforeunload', ask);
    return () => {
      forms.delete(form);
      window.removeEventListener('beforeunload', ask);
    };
  }, [dirty]);
}
