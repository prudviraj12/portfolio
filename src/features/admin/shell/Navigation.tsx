'use client';

import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import { useId } from 'react';
import { cx } from '../ui';
import { NewTabIcon } from '../ui/icons';
import styles from './Navigation.module.css';
import { currentEntry, INBOX_PATH, NAVIGATION } from './places';
import { SignOutButton } from './SignOutButton';

function Pending() {
  const { pending } = useLinkStatus();
  return <span className={styles.pending} data-on={pending || undefined} aria-hidden="true" />;
}

interface NavigationProps {
  unreadMessages: number | undefined;
  /** Side by side instead of one below the other. */
  columns?: boolean;
}

/** The list of places. Used in the sidebar and in the menu, of which only one is ever visible. */
export function Navigation({ unreadMessages, columns = false }: NavigationProps) {
  const id = useId();
  const pathname = usePathname();
  const current = currentEntry(pathname);
  return (
    <nav aria-label="Dashboard" className={cx(styles.groups, columns && styles.columns)}>
      {NAVIGATION.map((group, index) => (
        <div key={group.label ?? 'start'} className={styles.group}>
          {group.label && (
            <p id={`${id}-${index}`} className={styles.groupLabel}>
              {group.label}
            </p>
          )}
          <ul role="list" aria-labelledby={group.label ? `${id}-${index}` : undefined}>
            {group.entries.map((entry) => (
              <li key={entry.href}>
                <Link
                  href={entry.href}
                  prefetch={false}
                  className={styles.entry}
                  /* "page" is this very page, "true" is the list it was opened from. */
                  aria-current={entry === current ? (entry.href === pathname ? 'page' : 'true') : undefined}
                >
                  {entry.label}
                  <Pending />
                  {entry.href === INBOX_PATH && unreadMessages ? (
                    <span className={styles.count}>
                      {unreadMessages}
                      <span className="visually-hidden"> unread</span>
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Who is signed in, the public site and the way out. */
export function Account({ email }: { email: string }) {
  return (
    <div className={styles.account}>
      <p className={styles.email} title={email}>
        <span className="visually-hidden">Signed in as </span>
        {email}
      </p>
      <div className={styles.accountActions}>
        {/* A plain link: the public pages belong to a different shell and open beside this one. */}
        <a href="/" target="_blank" rel="noopener" className={styles.accountAction}>
          View site
          <NewTabIcon />
          <span className="visually-hidden"> (opens in a new tab)</span>
        </a>
        <SignOutButton className={styles.accountAction} />
      </div>
    </div>
  );
}
