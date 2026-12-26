'use client';

import { createContext, useContext, useId, type ReactNode } from 'react';
import { cx } from './cx';
import styles from './Field.module.css';
import { ErrorIcon } from './icons';

interface FieldLink {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
  required: boolean;
}

const FieldContext = createContext<FieldLink | null>(null);

interface LinkedProps {
  id?: string | undefined;
  'aria-describedby'?: string | undefined;
  'aria-invalid'?: boolean | 'true' | 'false' | 'grammar' | 'spelling' | undefined;
  'aria-required'?: boolean | 'true' | 'false' | undefined;
}

/**
 * What ties a control to the `Field` around it: id, description, error and required state. Anything the
 * control was given directly wins. Used by every input in this kit, and by custom ones if you write one.
 */
export function useFieldLink(own: LinkedProps): LinkedProps {
  const field = useContext(FieldContext);
  if (!field) return own;
  return {
    id: own.id ?? field.id,
    'aria-describedby': cx(own['aria-describedby'], field.describedBy) || undefined,
    'aria-invalid': own['aria-invalid'] ?? (field.invalid || undefined),
    'aria-required': own['aria-required'] ?? (field.required || undefined),
  };
}

export interface FieldProps {
  label: string;
  /** Keep the label for assistive technology only, for example for the single input of a list row. */
  labelHidden?: boolean;
  /** What to write here, or where it appears. Shown before the control, where it helps. */
  hint?: ReactNode;
  /** What is wrong and how to fix it. Tied to the control and marked with a sign, not only a colour. */
  error?: string | null | undefined;
  /** Marks a field that may stay empty. Everything else is required. */
  optional?: boolean;
  /** Characters used and allowed. Longer text is not cut off, so a pasted paragraph is never lost. */
  count?: { used: number; max: number };
  className?: string;
  /** One control from this kit. It picks up the label, hint and error by itself. */
  children: ReactNode;
}

/** A label, a control, and everything that explains it. */
export function Field({
  label,
  labelHidden = false,
  hint,
  error,
  optional = false,
  count,
  className,
  children,
}: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const countId = `${id}-count`;
  const over = count ? count.used - count.max : 0;
  const link: FieldLink = {
    id,
    describedBy: cx(hint && hintId, error && errorId, count && countId) || undefined,
    invalid: Boolean(error) || over > 0,
    required: !optional,
  };

  return (
    <div className={cx(styles.field, className)}>
      <div className={cx(labelHidden && 'visually-hidden')}>
        <label htmlFor={id} className={styles.label}>
          {label}
          {optional && <span className={styles.optional}> (optional)</span>}
        </label>
        {hint && (
          <p id={hintId} className={styles.hint}>
            {hint}
          </p>
        )}
      </div>
      <FieldContext value={link}>{children}</FieldContext>
      {(error || count) && (
        <div className={styles.below}>
          {error && <FieldError id={errorId}>{error}</FieldError>}
          {count && (
            <p id={countId} className={styles.count} data-over={over > 0 || undefined}>
              {count.used} of {count.max}
              {over > 0 && `, ${over} too many`}
            </p>
          )}
        </div>
      )}
      {count && (
        /* Fixed sentences on purpose: a number here would be read out after every key. */
        <span role="status" className="visually-hidden">
          {over > 0 ? 'Longer than allowed' : over > -20 ? 'Close to the limit' : ''}
        </span>
      )}
    </div>
  );
}

function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className={styles.error}>
      <ErrorIcon />
      <span>{children}</span>
    </p>
  );
}

export interface FieldGroupProps {
  label: string;
  hint?: ReactNode;
  error?: string | null | undefined;
  className?: string;
  children: ReactNode;
}

/** Several fields that belong together, such as the two colours of an event. */
export function FieldGroup({ label, hint, error, className, children }: FieldGroupProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <fieldset
      className={cx(styles.group, className)}
      aria-describedby={cx(hint && hintId, error && errorId) || undefined}
    >
      <legend className={styles.legend}>{label}</legend>
      {hint && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      {/* The fields inside have their own labels; the group's error must not leak into them. */}
      <FieldContext value={null}>{children}</FieldContext>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </fieldset>
  );
}

/**
 * Moves the keyboard to the first control with an error. Call it after a failed save, once the errors
 * are on the page. Returns false when there is none.
 */
export function focusFirstError(within: ParentNode): boolean {
  const control = within.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (!control) return false;
  control.focus({ preventScroll: true });
  control.scrollIntoView({ block: 'center' });
  return true;
}
