'use client';

import Link from 'next/link';
import { redirect, usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Silhouette } from '@/components/Silhouette';
import { ADMIN_HOME, plural, SIGN_IN_PATH, ToastProvider } from '../ui';
import { CloseIcon, MenuIcon } from '../ui/icons';
import styles from './AdminShell.module.css';
import { LeaveGuard } from './LeaveGuard';
import { Account, Navigation } from './Navigation';
import { currentEntry, INBOX_PATH } from './places';
import { SessionDialog } from './SessionDialog';

export interface AdminShellProps {
  /** Null when nobody with access is signed in. Then there is no frame, only the page. */
  owner: { email: string } | null;
  /** Leave it out when the number is not known. Zero and unknown both show nothing. */
  unreadMessages?: number | undefined;
  children: ReactNode;
}

/**
 * The frame around every dashboard page: navigation, landmarks, messages and the two safety nets for unsaved
 * text. It is not what protects the pages: each of them calls `requireOwnerPage()` itself.
 */
export function AdminShell({ owner, unreadMessages, children }: AdminShellProps) {
  const pathname = usePathname();
  if (pathname === SIGN_IN_PATH) return <Bare>{children}</Bare>;
  /* Before anything is sent, so a stranger gets a real redirect and never sees the frame. */
  if (!owner) redirect(SIGN_IN_PATH);
  return (
    <ToastProvider>
      <Frame email={owner.email} unreadMessages={unreadMessages} pathname={pathname}>
        {children}
      </Frame>
      <LeaveGuard />
      <SessionDialog />
    </ToastProvider>
  );
}

function Bare({ children }: { children: ReactNode }) {
  return (
    <main id="main" tabIndex={-1} className={styles.bare}>
      {children}
    </main>
  );
}

interface FrameProps {
  email: string;
  unreadMessages: number | undefined;
  pathname: string;
  children: ReactNode;
}

function Frame({ email, unreadMessages, pathname, children }: FrameProps) {
  const main = useRef<HTMLElement>(null);
  const lastPath = useRef(pathname);

  /* After a link inside the dashboard, the keyboard starts at the new page and not at the old link. */
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <div className={styles.frame}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className={styles.topbar}>
        {/* A new page gets a new menu, which is closed. */}
        <Menu key={pathname} email={email} unreadMessages={unreadMessages} />
        <span className={styles.place}>{currentEntry(pathname)?.label}</span>
        {unreadMessages ? (
          <Link href={INBOX_PATH} prefetch={false} className={styles.unread}>
            {plural(unreadMessages, 'unread', 'unread')}
          </Link>
        ) : null}
      </header>
      <div className={styles.sidebar}>
        <Brand />
        <Navigation unreadMessages={unreadMessages} />
        <Account email={email} />
      </div>
      <main ref={main} id="main" tabIndex={-1} className={styles.main}>
        {children}
      </main>
    </div>
  );
}

function Brand() {
  return (
    <Link href={ADMIN_HOME} prefetch={false} className={styles.brand}>
      <Silhouette shape="pr" size={26} />
      Dashboard
    </Link>
  );
}

function Menu({ email, unreadMessages }: { email: string; unreadMessages: number | undefined }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const close = (): void => dialog.current?.close();
  return (
    <>
      <button
        type="button"
        className={styles.menuButton}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
      >
        <MenuIcon />
        Menu
      </button>
      <dialog
        ref={dialog}
        className={styles.menu}
        aria-label="Dashboard menu"
        onClose={() => setOpen(false)}
        onClick={(event) => {
          const link = event.target instanceof Element ? event.target.closest('a') : null;
          /* Outside the sheet, or the page that is already open behind it. */
          if (event.target === event.currentTarget || link?.getAttribute('aria-current') === 'page') close();
        }}
      >
        <div className={styles.sheet}>
          <div className={styles.sheetTop}>
            <button type="button" className={styles.menuButton} onClick={close}>
              <CloseIcon />
              Close
            </button>
          </div>
          <Navigation unreadMessages={unreadMessages} />
          <Account email={email} />
        </div>
      </dialog>
    </>
  );
}
