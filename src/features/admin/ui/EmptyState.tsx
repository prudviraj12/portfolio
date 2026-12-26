import type { ReactNode } from 'react';
import styles from './EmptyState.module.css';

export interface EmptyStateProps {
  /** Says what is missing, for example "No messages yet". */
  title: string;
  /** Says what will appear here, or why there is nothing. */
  children?: ReactNode;
  action?: ReactNode;
}

/** Shown in place of a list that has no rows. Only for "there is nothing", never for "it could not be loaded". */
export function EmptyState({ title, children, action }: EmptyStateProps) {
  return (
    <div className={styles.empty}>
      <p className={styles.title}>{title}</p>
      {children && <p className={styles.text}>{children}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}
