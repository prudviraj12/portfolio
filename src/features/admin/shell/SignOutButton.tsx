'use client';

import { useState } from 'react';
import { authApi, ConfirmDialog, hasUnsavedChanges, leaveOnPurpose, SIGN_IN_PATH, useToast } from '../ui';

/** Ends the session. A full page load follows, so nothing private stays in the memory of the tab. */
export function SignOutButton({ className }: { className?: string | undefined }) {
  const notify = useToast();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);

  const signOut = async (): Promise<void> => {
    setBusy(true);
    try {
      await authApi.post('/sign-out');
      leaveOnPurpose();
      window.location.assign(SIGN_IN_PATH);
    } catch {
      setBusy(false);
      notify({ tone: 'error', message: 'Signing out did not work, so you are still signed in. Try again.' });
    }
  };

  return (
    <>
      <button
        type="button"
        className={className}
        aria-disabled={busy || undefined}
        onClick={() => {
          if (busy) return;
          if (hasUnsavedChanges()) setAsking(true);
          else void signOut();
        }}
      >
        {busy ? 'Signing out' : 'Sign out'}
      </button>
      <ConfirmDialog
        open={asking}
        onClose={() => setAsking(false)}
        title="Sign out without saving?"
        confirmLabel="Discard and sign out"
        busyLabel="Signing out"
        cancelLabel="Stay on this page"
        onConfirm={signOut}
      >
        <p>Some changes on this page have not been saved. Signing out discards them.</p>
      </ConfirmDialog>
    </>
  );
}
