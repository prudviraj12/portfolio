import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './AdminPage.module.css';
import { cx } from './cx';
import { BackIcon } from './icons';

export interface AdminPageProps {
  title: string;
  /** One or two sentences on what this page changes. */
  lead?: ReactNode;
  /** The list this page came from. */
  back?: { href: string; label: string };
  /** Usually a `StatusBadge`. */
  status?: ReactNode;
  /** Buttons that belong to the whole page, such as "Add project". Saving belongs in a `Toolbar`. */
  actions?: ReactNode;
  /** `reading` is a comfortable column for forms, `wide` is for lists and figures. */
  width?: 'reading' | 'wide';
  children: ReactNode;
}

/** The frame every dashboard page starts with: way back, title, state, actions, then the content. */
export function AdminPage({
  title,
  lead,
  back,
  status,
  actions,
  width = 'reading',
  children,
}: AdminPageProps) {
  return (
    <div className={cx(styles.page, width === 'wide' && styles.wide)}>
      <header className={styles.header}>
        <div className={styles.words}>
          {back && (
            <Link href={back.href} prefetch={false} className={styles.back}>
              <BackIcon />
              {back.label}
            </Link>
          )}
          <h1 className={styles.title}>{title}</h1>
          {lead && <p className={styles.lead}>{lead}</p>}
          {status && <div className={styles.status}>{status}</div>}
        </div>
        {actions && <div className={styles.actions}>{actions}</div>}
      </header>
      {children}
    </div>
  );
}

export interface PageSectionProps {
  title: string;
  /** Needed only for links to this part of the page. */
  id?: string;
  lead?: ReactNode;
  children: ReactNode;
}

/** A titled part of a long page, such as "Problem" or "Search preview" in the project form. */
export function PageSection({ title, id, lead, children }: PageSectionProps) {
  return (
    <section id={id} className={styles.section}>
      <div>
        <h2 className={styles.sectionTitle}>{title}</h2>
        {lead && <p className={styles.sectionLead}>{lead}</p>}
      </div>
      {children}
    </section>
  );
}
