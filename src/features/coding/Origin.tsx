import type { ReactNode } from 'react';
import type { Origin as Source } from '@/lib/stats';
import { longDate } from './city';
import styles from './Origin.module.css';

/** A day the owner stated has no time of day. */
function Moment({ value }: { value: string }) {
  const dayOnly = /T00:00:00(\.000)?Z$/.test(value);
  return (
    <time dateTime={dayOnly ? value.slice(0, 10) : value}>
      {longDate(value.slice(0, 10))}
      {dayOnly ? null : `, ${value.slice(11, 16)} UTC`}
    </time>
  );
}

const WORDS: Record<Source, string> = {
  api: 'from GitHub’s public API.',
  import: 'entered by me.',
  snapshot: 'from GitHub’s public API, kept as a saved copy.',
};

/** Where numbers come from and how old they are. Never left out. */
export function Origin({
  updated,
  origin,
  stale = false,
  children,
}: {
  updated: string;
  origin: Source;
  stale?: boolean;
  children?: ReactNode;
}) {
  return (
    <p className={styles.origin} data-origin={origin}>
      <span className={styles.updated}>
        Last updated <Moment value={updated} />
      </span>
      {', '}
      {WORDS[origin]}{' '}
      {stale && origin === 'api' ? 'GitHub is quiet right now, so this is the saved copy. ' : null}
      {children}
    </p>
  );
}

/** A quiet way out to a profile. */
export function Profile({ href, children }: { href: string | undefined; children: ReactNode }) {
  return href ? (
    <a href={href} target="_blank" rel="noopener" className={styles.profile}>
      {children}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  ) : null;
}
