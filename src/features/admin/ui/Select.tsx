'use client';

import type { ComponentProps } from 'react';
import { cx } from './cx';
import { useFieldLink } from './Field';
import { ChevronIcon } from './icons';
import styles from './Select.module.css';

export interface SelectOption<Value extends string = string> {
  value: Value;
  label: string;
  disabled?: boolean;
}

export interface SelectProps<Value extends string> extends Omit<
  ComponentProps<'select'>,
  'value' | 'defaultValue' | 'children' | 'multiple'
> {
  value: Value;
  /** For "nothing chosen", add an option with an empty value and a label such as "None". */
  options: readonly SelectOption<Value>[];
  /** Receives one of the given values, with its exact type. */
  onValue?: (value: Value) => void;
}

/** One choice from a list. The browser's own control, so it works with every keyboard and phone. */
export function Select<Value extends string>({
  value,
  options,
  onValue,
  onChange,
  className,
  ...rest
}: SelectProps<Value>) {
  return (
    <div className={styles.frame}>
      <select
        {...rest}
        {...useFieldLink(rest)}
        value={value}
        className={cx(styles.select, className)}
        onChange={(event) => {
          onChange?.(event);
          const chosen = options.find((option) => option.value === event.currentTarget.value);
          if (chosen) onValue?.(chosen.value);
        }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      <span className={styles.sign} aria-hidden="true">
        <ChevronIcon />
      </span>
    </div>
  );
}
