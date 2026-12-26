'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { message } from '@/server/db/schema';
import { adminApi, Button, ConfirmDialog, DataList, DataRow, DateTime, describeError, Notice } from '../ui';
import styles from './editor.module.css';
type Letter = Pick<
  typeof message.$inferSelect,
  'id' | 'name' | 'email' | 'purpose' | 'body' | 'status' | 'delivery' | 'createdAt'
>;
export function Inbox({ initial }: { initial: Letter[] }) {
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [archived, setArchived] = useState(false);
  const [remove, setRemove] = useState<Letter | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  async function mark(id: string, action: Letter['status']) {
    setBusy(true);
    setProblem('');
    try {
      await adminApi.post('/messages', { id, action });
      router.refresh();
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, status: action } : m)));
    } catch (e) {
      setProblem(describeError(e));
    } finally {
      setBusy(false);
    }
  }
  const visible = messages.filter((m) => (m.status === 'archived') === archived);
  return (
    <>
      <Button onClick={() => setArchived(!archived)}>{archived ? 'Back to inbox' : 'View archive'}</Button>
      {problem && <Notice tone="error">{problem}</Notice>}
      {!visible.length ? (
        <Notice>{archived ? 'Archive is empty.' : 'Inbox is empty.'}</Notice>
      ) : (
        <DataList label={archived ? 'Archive' : 'Messages'}>
          {visible.map((m) => (
            <DataRow
              key={m.id}
              title={m.name + ' · ' + m.purpose}
              strong={m.status === 'unread'}
              detail={
                <>
                  <p>
                    {m.status} · <DateTime value={m.createdAt} /> · Email {m.delivery}
                  </p>
                  <a href={'mailto:' + encodeURIComponent(m.email)}>{m.email}</a>
                  <p className={styles.body}>{m.body}</p>
                  <div className={styles.actions}>
                    <Button
                      aria-disabled={busy}
                      onClick={() => mark(m.id, m.status === 'read' ? 'unread' : 'read')}
                    >
                      {archived ? 'Restore' : m.status === 'read' ? 'Mark unread' : 'Mark read'}
                    </Button>
                    {!archived && (
                      <Button aria-disabled={busy} onClick={() => mark(m.id, 'archived')}>
                        Archive
                      </Button>
                    )}
                    <Button variant="danger" aria-disabled={busy} onClick={() => setRemove(m)}>
                      Delete
                    </Button>
                  </div>
                </>
              }
            />
          ))}
        </DataList>
      )}
      {remove && (
        <ConfirmDialog
          open
          title={'Delete message from ' + remove.name + '?'}
          confirmLabel="Delete message"
          onClose={() => setRemove(null)}
          onConfirm={async () => {
            await adminApi.post('/messages', { id: remove.id, action: 'delete' });
            router.refresh();
            setMessages((prev) => prev.filter((m) => m.id !== remove.id));
          }}
        >
          The inbox copy will be permanently removed.
        </ConfirmDialog>
      )}
    </>
  );
}
