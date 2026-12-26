import type { ReactNode } from 'react';
import styles from './Toolbar.module.css';

export interface ToolbarProps {
  /** Names the group for assistive technology, for example "Project actions". */
  label: string;
  /** Where things stand: a `StatusBadge`, "Saved at 14:05", "2 fields need attention". */
  status?: ReactNode;
  /** Buttons, the primary one last. What removes something belongs at the end of the page, not here. */
  children: ReactNode;
}

/** The actions of an editing page. Put it last in the page: it stays in view at the bottom edge while the form scrolls. */
export function Toolbar({ label, status, children }: ToolbarProps) {
  return (
    <div role="group" aria-label={label} className={styles.toolbar}>
      {status && <div className={styles.status}>{status}</div>}
      <div className={styles.actions}>{children}</div>
    </div>
  );
}
