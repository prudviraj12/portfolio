'use client';

import { useEffect, useState } from 'react';
import { Button, ButtonLink, Dialog, DialogActions, SESSION_ENDED_EVENT, SIGN_IN_PATH } from '../ui';

/**
 * Shown when the session is over while the page still holds unsaved text. Going to the sign-in page would throw
 * that text away, so signing in happens in a second tab.
 */
export function SessionDialog() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const show = (): void => setOpen(true);
    window.addEventListener(SESSION_ENDED_EVENT, show);
    return () => window.removeEventListener(SESSION_ENDED_EVENT, show);
  }, []);

  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      title="You have been signed out"
      alert
      describedBy="session-ended"
    >
      <p id="session-ended">
        What you typed is still on this page, but it is not saved. Sign in again in a new tab, then come back
        here and save.
      </p>
      <DialogActions>
        <Button onClick={() => setOpen(false)}>Back to the page</Button>
        <ButtonLink href={SIGN_IN_PATH} newTab variant="primary" onClick={() => setOpen(false)}>
          Sign in
        </ButtonLink>
      </DialogActions>
    </Dialog>
  );
}
