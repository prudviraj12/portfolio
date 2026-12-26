'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cx } from './cx';
import styles from './Dialog.module.css';

export interface DialogProps {
  open: boolean;
  /** Called however the dialog is closed: a button, Escape, or a press outside. */
  onClose: () => void;
  title: string;
  /**
   * Mounted only while open, so its state starts fresh every time. The first control receives the focus.
   * End with `DialogActions` for the buttons.
   */
  children: ReactNode;
  size?: 'small' | 'large';
  /** Stay open while something is under way. */
  locked?: boolean;
  /** For a question that needs an answer before anything else. */
  alert?: boolean;
  /** Id of the text that explains the dialog, read out together with the title. */
  describedBy?: string;
}

/** The browser's own modal dialog: the page behind is out of reach and the focus returns when it closes. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  size = 'small',
  locked = false,
  alert = false,
  describedBy,
}: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) {
      node.close();
      /* The button that opened it may be gone, for example after deleting its row. */
      if (document.activeElement === document.body) document.getElementById('main')?.focus();
    }
  }, [open]);

  return (
    <dialog
      ref={dialog}
      role={alert ? 'alertdialog' : undefined}
      className={cx(styles.dialog, size === 'large' && styles.large)}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      onCancel={(event) => {
        /* A file input inside sends the same event when its picker is dismissed. */
        if (event.target === event.currentTarget && locked) event.preventDefault();
      }}
      onClose={(event) => {
        if (event.target === event.currentTarget && open) onClose();
      }}
      onPointerDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        /* Selecting text and letting go outside is not a wish to close. */
        if (event.target === event.currentTarget && pressedOutside.current && !locked) onClose();
      }}
    >
      {open && (
        <div className={styles.content}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** The buttons at the end of a dialog. Put the safe choice first and the action last. */
export function DialogActions({ children }: { children: ReactNode }) {
  return <div className={styles.actions}>{children}</div>;
}
