'use client';

import { redirect, usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { SIGN_IN_PATH, ToastProvider } from '../ui';
import styles from './AdminShell.module.css';
import { Frame } from './Frame';
import { LeaveGuard } from './LeaveGuard';
import { SessionDialog } from './SessionDialog';
import { SessionKeeper } from './SessionKeeper';

export interface AdminShellProps {
  /** Null when nobody with access is signed in. Then there is no frame, only the sign-in page. */
  owner: { email: string } | null;
  /**
   * Leave it out when the number is not known. Zero and unknown both show nothing. It comes from the layout, so
   * a page that changes it has to call `router.refresh()`.
   */
  unreadMessages?: number | undefined;
  children: ReactNode;
}

/**
 * What surrounds every dashboard page: navigation, landmarks, short messages and the safety nets for unsaved
 * text. It is not what protects the pages: each of them calls `requireOwnerPage()` itself.
 */
export function AdminShell({ owner, unreadMessages, children }: AdminShellProps) {
  const pathname = usePathname();
  if (pathname === SIGN_IN_PATH) {
    return (
      <main id="main" tabIndex={-1} className={styles.bare}>
        {children}
      </main>
    );
  }
  /* Before anything is sent, so a stranger gets a real redirect and never sees the frame. */
  if (!owner) redirect(SIGN_IN_PATH);
  return (
    <ToastProvider>
      <Frame email={owner.email} unreadMessages={unreadMessages}>
        {children}
      </Frame>
      <LeaveGuard />
      <SessionKeeper />
      <SessionDialog />
    </ToastProvider>
  );
}
