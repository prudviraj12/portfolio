'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  adminApi,
  ApiError,
  Button,
  ConfirmDialog,
  describeError,
  Field,
  Notice,
  PageSection,
  TextArea,
  useUnsavedChanges,
} from '../ui';

export function StatsImport() {
  const router = useRouter();
  const [text, setText] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState('');
  const [failure, setFailure] = useState('');
  useUnsavedChanges(Boolean(text));
  return (
    <PageSection
      title="Import a saved snapshot"
      lead="Use your public data only. The import replaces this source and becomes visible immediately."
    >
      <Field
        label="Snapshot JSON"
        hint="Include source (github or leetcode) and data as described in the README."
      >
        <TextArea
          value={text}
          rows={7}
          onValue={(value) => {
            setText(value);
            setFailure('');
            setResult('');
          }}
        />
      </Field>
      {failure && <Notice tone="error">{failure}</Notice>}
      {result && <Notice tone="success">{result}</Notice>}
      <Button
        variant="primary"
        aria-disabled={!text.trim()}
        onClick={() => {
          try {
            JSON.parse(text);
            setConfirm(true);
          } catch {
            setFailure('Enter valid JSON.');
          }
        }}
      >
        Import snapshot
      </Button>
      <ConfirmDialog
        open={confirm}
        tone="primary"
        title="Replace this snapshot?"
        confirmLabel="Import and publish"
        onClose={() => setConfirm(false)}
        onConfirm={async () => {
          try {
            await adminApi.post('/stats', JSON.parse(text));
            setText('');
            setResult('Snapshot imported.');
            router.refresh();
          } catch (error) {
            setFailure(
              [
                describeError(error),
                ...(error instanceof ApiError
                  ? Object.entries(error.fields).map(([key, msg]) => key + ' · ' + msg)
                  : []),
              ].join(' '),
            );
          }
        }}
      >
        Check the data is accurate and safe to share.
      </ConfirmDialog>
    </PageSection>
  );
}
