'use client';

import { useId, type ComponentProps, type ReactNode } from 'react';
import styles from './Checkbox.module.css';
import { cx } from './cx';

export interface CheckboxProps extends Omit<ComponentProps<'input'>, 'type' | 'size' | 'children'> {
  label: ReactNode;
  hint?: ReactNode;
  /** Shorthand for `onChange` when only the state matters. */
  onValue?: (checked: boolean) => void;
}

/** One yes or no that takes effect when the form is saved. For something that acts at once, use `Switch`. */
export function Checkbox({ label, hint, onValue, onChange, className, id, ...rest }: CheckboxProps) {
  const generated = useId();
  const control = id ?? generated;
  const hintId = `${control}-hint`;
  return (
    <div className={cx(styles.row, className)}>
      <input
        {...rest}
        type="checkbox"
        id={control}
        className={styles.box}
        aria-describedby={cx(rest['aria-describedby'], hint && hintId) || undefined}
        onChange={(event) => {
          onChange?.(event);
          onValue?.(event.currentTarget.checked);
        }}
      />
      <label htmlFor={control} className={styles.label}>
        {label}
      </label>
      {hint && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
    </div>
  );
}
