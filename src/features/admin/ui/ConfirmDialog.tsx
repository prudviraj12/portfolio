'use client';

import { useId, useState, type ReactNode } from 'react';
import { describeError } from './api';
import { Button } from './Button';
import styles from './ConfirmDialog.module.css';
import { Dialog, DialogActions } from './Dialog';
import { Notice } from './Notice';
import { TextInput } from './TextInput';

export interface ConfirmDialogProps {
  open: boolean;
  /** Called when the owner decides against it, and after `onConfirm` has succeeded. */
  onClose: () => void;
  /** Names the thing, for example "Delete OPD Triage Assistant?". */
  title: string;
  /** What will happen, and what will not. */
  children: ReactNode;
  /** The action by name, for example "Delete project". Never "OK" or "Yes". */
  confirmLabel: string;
  busyLabel?: string;
  cancelLabel?: string;
  /** `danger` for anything that removes or hides something, `primary` for the rest. */
  tone?: 'danger' | 'primary';
  /** For what cannot be undone: this text has to be typed first. Capitals and spaces around it do not matter. */
  typeToConfirm?: string;
  /** May return a promise. The dialog stays open until it resolves and shows the reason when it fails. */
  onConfirm: () => void | Promise<unknown>;
}

const simplify = (text: string): string => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');

/** Asks before something that is hard to undo. The safe answer comes first and is never the risky one. */
export function ConfirmDialog({ open, title, ...question }: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const textId = useId();
  return (
    <Dialog open={open} onClose={question.onClose} title={title} locked={busy} alert describedBy={textId}>
      <Question {...question} textId={textId} busy={busy} setBusy={setBusy} />
    </Dialog>
  );
}

interface QuestionProps extends Omit<ConfirmDialogProps, 'open' | 'title'> {
  textId: string;
  busy: boolean;
  setBusy: (busy: boolean) => void;
}

/* A component of its own, so that the typed text and the last failure are gone when the dialog reopens. */
function Question({
  children,
  textId,
  confirmLabel,
  busyLabel = 'Working',
  cancelLabel = 'Cancel',
  tone = 'danger',
  typeToConfirm,
  onConfirm,
  onClose,
  busy,
  setBusy,
}: QuestionProps) {
  const inputId = useId();
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const allowed = typeToConfirm === undefined || simplify(typed) === simplify(typeToConfirm);

  const confirm = async (): Promise<void> => {
    setBusy(true);
    setProblem(null);
    try {
      await onConfirm();
      onClose();
    } catch (error) {
      setProblem(describeError(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div id={textId} className={styles.text}>
        {children}
      </div>
      {typeToConfirm !== undefined && (
        <div className={styles.proof}>
          <label htmlFor={inputId}>
            Type <strong>{typeToConfirm}</strong> to confirm
          </label>
          <TextInput
            id={inputId}
            value={typed}
            onValue={setTyped}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </div>
      )}
      {problem && <Notice tone="error">{problem}</Notice>}
      <DialogActions>
        <Button onClick={onClose} aria-disabled={busy}>
          {cancelLabel}
        </Button>
        {/* Not a submit button: Enter in the text field must not remove anything. */}
        <Button variant={tone} busy={busy} busyLabel={busyLabel} aria-disabled={!allowed} onClick={confirm}>
          {confirmLabel}
        </Button>
      </DialogActions>
    </>
  );
}
