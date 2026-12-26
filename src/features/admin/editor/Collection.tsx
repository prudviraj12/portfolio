'use client';
import { useState } from 'react';
import {
  adminApi,
  DataList,
  DataRow,
  describeError,
  IconButton,
  Notice,
  StatusBadge,
  type PublishState,
} from '../ui';
import { UpIcon, DownIcon } from '../ui/icons';

interface Row {
  slug: string;
  name: string;
  status: PublishState;
}
export function Collection({ initial, kind }: { initial: Row[]; kind: string }) {
  const [rows, setRows] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [announcement, setAnnouncement] = useState('');
  async function move(index: number, step: number) {
    const next = rows.slice();
    const [row] = next.splice(index, 1);
    if (!row) return;
    next.splice(index + step, 0, row);
    setBusy(true);
    setProblem('');
    try {
      await adminApi.post('/content', { action: 'order', kind, slugs: next.map((r) => r.slug) });
      setRows(next);
      setAnnouncement(row.name + ' moved to position ' + (index + step + 1));
    } catch (e) {
      setProblem(describeError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {problem && <Notice tone="error">{problem}</Notice>}
      <span className="visually-hidden" role="status">
        {announcement}
      </span>
      {!rows.length ? (
        <Notice>No entries yet.</Notice>
      ) : (
        <DataList label="Entries">
          {rows.map(({ slug, name, status }, index) => (
            <DataRow
              key={slug}
              title={name}
              detail={slug}
              href={'/admin/content/' + kind + '/' + slug}
              status={<StatusBadge status={status} />}
              actions={
                <>
                  <IconButton
                    label={'Move ' + name + ' up'}
                    icon={<UpIcon />}
                    aria-disabled={busy || !index}
                    onClick={() => move(index, -1)}
                  />
                  <IconButton
                    label={'Move ' + name + ' down'}
                    icon={<DownIcon />}
                    aria-disabled={busy || index === rows.length - 1}
                    onClick={() => move(index, 1)}
                  />
                </>
              }
            />
          ))}
        </DataList>
      )}
    </>
  );
}
