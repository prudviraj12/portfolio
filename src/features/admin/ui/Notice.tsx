import type { ReactNode } from 'react';
import { cx } from './cx';
import { ErrorIcon, InfoIcon, SuccessIcon, WarningIcon } from './icons';
import styles from './Notice.module.css';

export type Tone = 'info' | 'success' | 'warning' | 'error';

const SIGNS: Record<Tone, () => ReactNode> = {
  info: InfoIcon,
  success: SuccessIcon,
  warning: WarningIcon,
  error: ErrorIcon,
};
/* Spoken before the text, because the sign and its colour are only visible. */
const WORDS: Record<Tone, string> = { info: 'Note', success: 'Done', warning: 'Warning', error: 'Error' };

export interface NoticeProps {
  tone?: Tone;
  title?: string;
  children?: ReactNode;
  /** One or two buttons or links that deal with it. */
  action?: ReactNode;
  /**
   * Errors interrupt (`alert`), the rest waits for a pause (`status`). Pass `note` for a text that is
   * simply part of the page.
   */
  role?: 'alert' | 'status' | 'note';
  className?: string;
}

/** Something to know about this page. For the result of an action, use a toast. */
export function Notice({ tone = 'info', title, children, action, role, className }: NoticeProps) {
  const Sign = SIGNS[tone];
  return (
    <div
      role={role ?? (tone === 'error' ? 'alert' : 'status')}
      className={cx(styles.notice, styles[tone], className)}
    >
      <span className={styles.sign}>
        <Sign />
      </span>
      <div className={styles.body}>
        <span className="visually-hidden">{WORDS[tone]}: </span>
        {title && <p className={styles.title}>{title}</p>}
        {children && <div className={styles.text}>{children}</div>}
        {action && <div className={styles.action}>{action}</div>}
      </div>
    </div>
  );
}
