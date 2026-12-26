'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Silhouette } from '@/components/Silhouette';
import { ADMIN_HOME, plural } from '../ui';
import { CloseIcon, MenuIcon } from '../ui/icons';
import styles from './Frame.module.css';
import { Account, Navigation } from './Navigation';
import { currentEntry, INBOX_PATH } from './places';

interface FrameProps {
  email: string;
  unreadMessages: number | undefined;
  children: ReactNode;
}

/** The page with its navigation: a bar with a menu on phones and tablets, a sidebar on wide windows. */
export function Frame({ email, unreadMessages, children }: FrameProps) {
  const pathname = usePathname();
  const main = useRef<HTMLElement>(null);
  const places = useRef<HTMLDivElement>(null);
  const lastPath = useRef(pathname);

  /* After a link inside the dashboard, the keyboard starts at the new page and not at the old link. */
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  /* On a low window the entry of this page can be further down in the list. */
  useEffect(() => {
    places.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, []);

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
      <header className={styles.sidebar}>
        <Link href={ADMIN_HOME} prefetch={false} className={styles.brand}>
          <Silhouette shape="pr" size={26} />
          Dashboard
        </Link>
        <div ref={places} className={styles.places}>
          <Navigation unreadMessages={unreadMessages} />
        </div>
        <Account email={email} />
      </header>
      <main ref={main} id="main" tabIndex={-1} className={styles.main}>
        {children}
      </main>
    </div>
  );
}

/** From here on the sidebar is there. The same width as in the stylesheet. */
const WIDE = '(min-width: 60rem)';

function Menu({ email, unreadMessages }: { email: string; unreadMessages: number | undefined }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const close = (): void => dialog.current?.close();

  /* Turning a tablet hides this menu. Left open, it would still block the page behind it. */
  useEffect(() => {
    const wide = window.matchMedia(WIDE);
    const onChange = (): void => {
      if (wide.matches) dialog.current?.close();
    };
    wide.addEventListener('change', onChange);
    return () => wide.removeEventListener('change', onChange);
  }, []);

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
          const outside = event.target === event.currentTarget;
          const alreadyThere = link?.getAttribute('aria-current') === 'page';
          /* `LeaveGuard` stopped the link and asks about unsaved text, which belongs to the page behind. */
          const stopped = link !== null && event.defaultPrevented;
          if (outside || alreadyThere || stopped) close();
        }}
      >
        <div className={styles.sheet}>
          <div className={styles.sheetTop}>
            <button type="button" className={styles.menuButton} onClick={close}>
              <CloseIcon />
              Close
            </button>
          </div>
          <Navigation unreadMessages={unreadMessages} columns />
          <Account email={email} />
        </div>
      </dialog>
    </>
  );
}
