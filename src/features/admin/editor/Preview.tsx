'use client';
import { useState } from 'react';
import { Button, adminApi, describeError, Notice } from '../ui';

export function Preview({ path, enabled }: { path: string; enabled: boolean }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function toggle() {
    setBusy(true);
    try {
      await adminApi.post('/preview', { enabled: !enabled });
      window.location.assign(enabled ? window.location.href : path);
    } catch (e) {
      setError(describeError(e));
      setBusy(false);
    }
  }
  return (
    <>
      {enabled && <Button onClick={() => window.location.assign(path)}>View drafts</Button>}
      <Button busy={busy} onClick={toggle}>
        {enabled ? 'Exit preview' : 'Preview drafts'}
      </Button>
      {error && <Notice tone="error">{error}</Notice>}
    </>
  );
}
