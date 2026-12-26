'use client';

import { useState, type ComponentProps } from 'react';
import { cx } from './cx';
import { useFieldLink } from './Field';
import styles from './TextInput.module.css';

export interface TextInputProps extends ComponentProps<'input'> {
  /** Shorthand for `onChange` when only the text matters. */
  onValue?: (value: string) => void;
  /** For addresses, slugs and colour codes, where every character counts. */
  mono?: boolean;
}

/** One line of text. Put it inside a `Field`, or give it an `aria-label`. */
export function TextInput({
  onValue,
  onChange,
  mono = false,
  className,
  type = 'text',
  ...rest
}: TextInputProps) {
  return (
    <input
      {...rest}
      {...useFieldLink(rest)}
      type={type}
      className={cx(styles.input, mono && styles.mono, className)}
      onChange={(event) => {
        onChange?.(event);
        onValue?.(event.currentTarget.value);
      }}
    />
  );
}

/** A password with a button to look at it. Showing it is a choice for one visit and is never remembered. */
export function PasswordInput({ className, ...rest }: Omit<TextInputProps, 'type' | 'mono'>) {
  const [shown, setShown] = useState(false);
  return (
    <div className={styles.frame}>
      <TextInput
        {...rest}
        type={shown ? 'text' : 'password'}
        className={cx(styles.withAction, className)}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
      />
      <button type="button" className={styles.action} onClick={() => setShown(!shown)}>
        {shown ? 'Hide' : 'Show'}
        <span className="visually-hidden"> password</span>
      </button>
    </div>
  );
}
