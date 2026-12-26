'use client';

import type { ComponentProps } from 'react';
import { cx } from './cx';
import { useFieldLink } from './Field';
import styles from './TextArea.module.css';

export interface TextAreaProps extends Omit<
  ComponentProps<'textarea'>,
  'value' | 'defaultValue' | 'children'
> {
  value: string;
  /** Shorthand for `onChange` when only the text matters. */
  onValue?: (value: string) => void;
}

/** Several lines of text. Starts at `rows` lines and grows with what is written, so nothing scrolls inside it. */
export function TextArea({ value, onValue, onChange, rows = 3, className, ...rest }: TextAreaProps) {
  return (
    <div className={styles.grow} data-text={value}>
      <textarea
        {...rest}
        {...useFieldLink(rest)}
        rows={rows}
        value={value}
        className={cx(styles.text, className)}
        onChange={(event) => {
          onChange?.(event);
          onValue?.(event.currentTarget.value);
        }}
      />
    </div>
  );
}
