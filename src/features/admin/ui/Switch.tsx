'use client';

import { useId, type ComponentProps, type ReactNode } from 'react';
import { cx } from './cx';
import styles from './Switch.module.css';

export interface SwitchProps extends Omit<
  ComponentProps<'input'>,
  'type' | 'role' | 'size' | 'checked' | 'defaultChecked' | 'children'
> {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  /** Words for the two states. "On" and "Off" unless something more specific helps, such as "Open" and "Closed". */
  states?: { on: string; off: string };
  onValue?: (checked: boolean) => void;
}

/** A setting that is either on or off. The state is written next to it, not only shown by position. */
export function Switch({
  label,
  hint,
  checked,
  states = { on: 'On', off: 'Off' },
  onValue,
  onChange,
  className,
  id,
  ...rest
}: SwitchProps) {
  const generated = useId();
  const control = id ?? generated;
  const hintId = `${control}-hint`;
  return (
    <div className={cx(styles.row, className)}>
      <label htmlFor={control} className={styles.label}>
        {label}
      </label>
      {/* The control already announces its state. */}
      <span className={styles.state} aria-hidden="true">
        {checked ? states.on : states.off}
      </span>
      <input
        {...rest}
        type="checkbox"
        role="switch"
        id={control}
        className={styles.switch}
        checked={checked}
        aria-describedby={cx(rest['aria-describedby'], hint && hintId) || undefined}
        onChange={(event) => {
          onChange?.(event);
          onValue?.(event.currentTarget.checked);
        }}
      />
      {hint && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
    </div>
  );
}
