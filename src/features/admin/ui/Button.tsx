'use client';

import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import styles from './Button.module.css';
import { cx } from './cx';
import { NewTabIcon } from './icons';

/**
 * - `primary`: the one thing this view is for. Use it once per view.
 * - `quiet`: everything else.
 * - `danger`: removes something. Never the default button of a form or dialog.
 */
export type ButtonVariant = 'primary' | 'quiet' | 'danger';

interface Appearance {
  variant?: ButtonVariant;
  /** Fill the available width, for example in the sign-in form. */
  wide?: boolean;
}

export interface ButtonProps extends ComponentProps<'button'>, Appearance {
  /** Work is under way: the button keeps its place, its width and the focus, and ignores further presses. */
  busy?: boolean;
  /** Shown instead of the label while busy, for example "Saving". Give it whenever `busy` can be true. */
  busyLabel?: string;
}

/** A button. `type` is "button" unless said otherwise, so it never submits a form by accident. */
export function Button({
  variant = 'quiet',
  wide = false,
  busy = false,
  busyLabel,
  type = 'button',
  className,
  children,
  onClick,
  'aria-disabled': ariaDisabled,
  ...rest
}: ButtonProps) {
  const blocked = busy || ariaDisabled === true || ariaDisabled === 'true';
  const working = busyLabel ?? (busy ? 'Working' : null);
  return (
    <button
      {...rest}
      type={type}
      className={cx(styles.button, styles[variant], wide && styles.wide, className)}
      /* Not `disabled`: that would drop the keyboard focus in the middle of the work. */
      aria-disabled={blocked || undefined}
      data-busy={busy || undefined}
      onClick={(event) => {
        if (blocked) event.preventDefault();
        else onClick?.(event);
      }}
    >
      {working ? (
        <span className={styles.labels}>
          <span className={cx(busy && styles.waiting)} aria-hidden={busy || undefined}>
            {children}
          </span>
          <span className={cx(!busy && styles.waiting)} aria-hidden={!busy || undefined}>
            <span className={styles.spinner} aria-hidden="true" />
            {working}
          </span>
        </span>
      ) : (
        children
      )}
    </button>
  );
}

export interface IconButtonProps extends Omit<ComponentProps<'button'>, 'aria-label' | 'children'> {
  /** Says what the button does and to what, for example "Move Python up". */
  label: string;
  icon: ReactNode;
}

/** A square button for well-known signs such as arrows and close. The label is spoken and shown on hover. */
export function IconButton({ label, icon, type = 'button', className, onClick, ...rest }: IconButtonProps) {
  const blocked = rest['aria-disabled'] === true || rest['aria-disabled'] === 'true';
  return (
    <button
      {...rest}
      type={type}
      className={cx(styles.button, styles.icon, className)}
      aria-label={label}
      title={label}
      data-icon-button=""
      onClick={(event) => {
        if (blocked) event.preventDefault();
        else onClick?.(event);
      }}
    >
      {icon}
    </button>
  );
}

export interface ButtonLinkProps extends Omit<ComponentProps<typeof Link>, 'href'>, Appearance {
  href: string;
  /** Opens beside the dashboard, so nothing being edited is left behind. Says so in the link. */
  newTab?: boolean;
}

/** A link that looks like a button. Use it whenever the result is another page. */
export function ButtonLink({
  variant = 'quiet',
  wide = false,
  newTab = false,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  const looks = cx(styles.button, styles[variant], wide && styles.wide, className);
  return (
    <Link
      prefetch={false}
      {...rest}
      {...(newTab ? { target: '_blank', rel: 'noopener' } : {})}
      className={looks}
    >
      {children}
      {newTab && (
        <>
          <NewTabIcon />
          <span className="visually-hidden"> (opens in a new tab)</span>
        </>
      )}
    </Link>
  );
}
