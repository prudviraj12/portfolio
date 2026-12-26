'use client';
import { useState } from 'react';
import type { listFiles } from '@/server/assets';
import {
  adminApi,
  Button,
  ButtonLink,
  ConfirmDialog,
  DataList,
  DataRow,
  describeError,
  Field,
  Notice,
  PageSection,
  TextInput,
} from '../ui';
import styles from './editor.module.css';
type FileRow = Awaited<ReturnType<typeof listFiles>>[number];

export function Files({ initial }: { initial: FileRow[] }) {
  const [files, setFiles] = useState(initial);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState<FileRow | null>(null);
  return (
    <>
      <PageSection
        title="Upload a certificate"
        lead="JPEG, PNG, WebP or unencrypted PDF up to 8 MiB. Images are decoded and re-encoded to remove metadata. Check PDFs yourself."
      >
        <form
          className={styles.stack}
          onSubmit={async (event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const body = new FormData(form);
            setBusy(true);
            setProblem('');
            try {
              const file = await adminApi.post<FileRow>('/assets', body);
              setFiles((prev) => [file, ...prev]);
              form.reset();
            } catch (e) {
              setProblem(describeError(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <input
            aria-label="Choose certificate"
            className={styles.upload}
            required
            type="file"
            name="file"
            accept="image/png,image/webp,image/jpeg,application/pdf"
            disabled={busy}
          />
          <Field label="File description" hint="Used to identify this file when attaching it.">
            <TextInput name="alt" maxLength={240} required disabled={busy} />
          </Field>
          {problem && <Notice tone="error">{problem}</Notice>}
          <Button type="submit" variant="primary" busy={busy} busyLabel="Uploading">
            Upload
          </Button>
        </form>
      </PageSection>
      <PageSection title="Library">
        {files.length ? (
          <DataList label="Uploaded files">
            {files.map((file) => (
              <DataRow
                key={file.id}
                title={file.filename}
                detail={file.alt}
                meta={Math.ceil(file.bytes / 1024) + ' KiB'}
                actions={
                  <>
                    <ButtonLink href={'/api/assets/' + file.id} newTab>
                      Preview
                    </ButtonLink>
                    <Button variant="danger" onClick={() => setRemove(file)}>
                      Delete
                    </Button>
                  </>
                }
              />
            ))}
          </DataList>
        ) : (
          <Notice>No files yet.</Notice>
        )}
      </PageSection>
      {remove && (
        <ConfirmDialog
          open
          title={'Delete ' + remove.filename + '?'}
          confirmLabel="Delete file"
          onClose={() => setRemove(null)}
          onConfirm={async () => {
            await adminApi.delete('/assets', { id: remove.id });
            setFiles((prev) => prev.filter((file) => file.id !== remove.id));
          }}
        >
          This removes the stored file permanently. Attached files must be detached first.
        </ConfirmDialog>
      )}
    </>
  );
}
