'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { IconButton } from './Button';
import { cx } from './cx';
import { CloseIcon, ErrorIcon, InfoIcon, SuccessIcon } from './icons';
import styles from './Toast.module.css';

export interface ToastInput {
  /** What has happened, in one short sentence. Only after it really has. */
  message: string;
  tone?: 'success' | 'info' | 'error';
  /** One way to react, such as "Undo". The message stays longer to leave time for it. */
  action?: { label: string; onAction: () => void };
}

interface ToastEntry extends ToastInput {
  id: number;
}

const SIGNS = { success: SuccessIcon, info: InfoIcon, error: ErrorIcon };
const MOST_AT_ONCE = 3;

const ToastContext = createContext<((toast: ToastInput) => void) | null>(null);

/** Wraps the dashboard once. The two regions exist before any message, so that screen readers notice changes. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<readonly ToastEntry[]>([]);
  const lastId = useRef(0);

  const notify = useCallback((toast: ToastInput) => {
    const id = ++lastId.current;
    setToasts((current) => [...current, { ...toast, id }].slice(-MOST_AT_ONCE));
  }, []);
  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const list = (errors: boolean): ReactNode =>
    toasts
      .filter((toast) => (toast.tone === 'error') === errors)
      .map((toast) => <Toast key={toast.id} toast={toast} onDismiss={dismiss} />);

  return (
    <ToastContext value={notify}>
      {children}
      <div className={styles.region}>
        <div role="alert" aria-atomic="false" className={styles.list}>
          {list(true)}
        </div>
        <div role="status" aria-atomic="false" className={styles.list}>
          {list(false)}
        </div>
      </div>
    </ToastContext>
  );
}

/**
 * Returns a function that shows a short message: `notify({ tone: 'success', message: 'Draft saved' })`. An open
 * dialog lies above it, so what goes wrong in there belongs in a `Notice` inside the dialog.
 */
export function useToast(): (toast: ToastInput) => void {
  const notify = useContext(ToastContext);
  if (!notify) throw new Error('useToast needs ToastProvider, which the dashboard layout provides');
  return notify;
}

/** How long a message stays. Errors wait until they are dismissed. */
function lifetime({ tone, action }: ToastInput): number | null {
  if (tone === 'error') return null;
  return action ? 12_000 : 6_000;
}

function Toast({ toast, onDismiss }: { toast: ToastEntry; onDismiss: (id: number) => void }) {
  const { id, message, action, tone = 'success' } = toast;
  /* Nobody loses a message they are reading or about to use. */
  const [held, setHeld] = useState(false);
  /* What had the focus before the buttons in here, usually a field somebody was typing in. */
  const cameFrom = useRef<HTMLElement | null>(null);
  const stays = lifetime(toast);
  const Sign = SIGNS[tone];

  useEffect(() => {
    if (held || stays === null) return;
    const timer = window.setTimeout(() => onDismiss(id), stays);
    return () => window.clearTimeout(timer);
  }, [held, stays, id, onDismiss]);

  const close = (): void => {
    if (cameFrom.current?.isConnected) cameFrom.current.focus({ preventScroll: true });
    onDismiss(id);
  };

  return (
    <div
      className={cx(styles.toast, styles[tone])}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={({ currentTarget, relatedTarget }) => {
        setHeld(true);
        if (relatedTarget instanceof HTMLElement && !currentTarget.contains(relatedTarget)) {
          cameFrom.current = relatedTarget;
        }
      }}
      onBlur={() => setHeld(false)}
    >
      <span className={styles.sign}>
        <Sign />
      </span>
      <p className={styles.message}>
        {tone === 'error' && <span className="visually-hidden">Error: </span>}
        {message}
      </p>
      {action && (
        <button
          type="button"
          className={styles.action}
          onClick={() => {
            close();
            action.onAction();
          }}
        >
          {action.label}
        </button>
      )}
      <IconButton label="Dismiss message" icon={<CloseIcon />} onClick={close} />
    </div>
  );
}
