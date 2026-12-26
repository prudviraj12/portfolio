import Link from 'next/link';
import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './DataList.module.css';

export interface DataListProps {
  /** Names the list for assistive technology, for example "Projects". */
  label: string;
  /** `DataRow` elements. Show an `EmptyState` instead when there are none. */
  children: ReactNode;
}

/** A list of entries, files or messages. Reads like a table on a wide screen and stacks on a phone. */
export function DataList({ label, children }: DataListProps) {
  return (
    <ul role="list" aria-label={label} className={styles.list}>
      {children}
    </ul>
  );
}

export interface DataRowProps {
  title: string;
  /** Where the entry opens. The whole row becomes the target. */
  href?: string;
  /** One or two lines below the title. */
  detail?: ReactNode;
  /** A small picture. Purely decorative here, because the title is right next to it. */
  media?: ReactNode;
  /** Usually a `StatusBadge`. */
  status?: ReactNode;
  /** A date, a size or another short fact. */
  meta?: ReactNode;
  /** Buttons for this entry. Name the entry in each label, for example "Move Ledgerly up". */
  actions?: ReactNode;
  /** Sets the title in bold, for example for an unread message. Say so in words in `status` as well. */
  strong?: boolean;
}

export function DataRow({ title, href, detail, media, status, meta, actions, strong = false }: DataRowProps) {
  return (
    <li className={styles.row}>
      {media && <div className={styles.media}>{media}</div>}
      <div className={styles.main}>
        {href ? (
          <Link
            href={href}
            prefetch={false}
            className={cx(styles.title, styles.link)}
            data-strong={strong || undefined}
          >
            {title}
          </Link>
        ) : (
          <span className={styles.title} data-strong={strong || undefined}>
            {title}
          </span>
        )}
        {detail && <div className={styles.detail}>{detail}</div>}
      </div>
      {(status || meta) && (
        <div className={styles.facts}>
          {status && <div className={styles.status}>{status}</div>}
          {meta && <div className={styles.meta}>{meta}</div>}
        </div>
      )}
      {actions && <div className={styles.actions}>{actions}</div>}
    </li>
  );
}
