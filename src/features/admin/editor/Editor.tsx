'use client';
import { useState } from 'react';
import type { ContentKind } from '@/content/schema';
import type { Entry, SavedEntry } from '@/server/content/repository';
import {
  adminApi,
  AdminPage,
  ApiError,
  Button,
  ButtonLink,
  ConfirmDialog,
  describeError,
  focusFirstError,
  leaveOnPurpose,
  Notice,
  publishState,
  StatusBadge,
  Toolbar,
  useUnsavedChanges,
} from '../ui';
import { blank, Fields, type Choices, type Shape } from './Fields';
import { Preview } from './Preview';
import styles from './editor.module.css';

interface Props {
  entry: Entry | null;
  schema: Shape;
  choices: Choices;
  title: string;
  kind: ContentKind;
  singleton: boolean;
  enabled: boolean;
  previewPath: string;
}
const labels = {
  delete: 'Delete entry',
  discard: 'Discard draft',
  unpublish: 'Unpublish',
  publish: 'Publish',
  save: 'Save draft',
  create: 'Create draft',
};

export function Editor({
  entry: initial,
  schema,
  choices,
  title,
  kind,
  singleton,
  enabled,
  previewPath,
}: Props) {
  const [entry, setEntry] = useState(initial);
  const stored = entry?.draft ?? entry?.published;
  const [data, setData] = useState<unknown>(() => stored ?? blank(schema));
  const [dirty, setDirty] = useState(false);
  const [problem, setProblem] = useState('');
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>(initial?.problems ?? {});
  const [warning, setWarning] = useState('');
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState<'delete' | 'discard' | 'unpublish' | null>(null);
  useUnsavedChanges(dirty);
  const base = '/admin/content/' + kind;
  const status = entry ? publishState(entry, { singleton }) : 'draft';
  async function run(action: keyof typeof labels) {
    setProblem('');
    setBusy(true);
    try {
      const slug = entry?.slug;
      const result = await adminApi.post<SavedEntry>('/content', {
        action,
        kind,
        slug,
        version: entry?.version,
        repeatSlug: action === 'delete' ? slug : undefined,
        data: action === 'save' || action === 'create' ? data : undefined,
      });
      if (action === 'delete' || action === 'create') {
        leaveOnPurpose();
        window.location.replace(action === 'delete' ? base : base + '/' + result.entry.slug);
        return;
      }
      setEntry(result.entry);
      setData(result.entry.draft ?? result.entry.published);
      setErrors({});
      setWarning(result.warnings.map((w) => w.message).join(' '));
      setDirty(false);
    } catch (e) {
      if (question) throw e;
      setProblem(describeError(e));
      setErrors(e instanceof ApiError ? e.fields : {});
      requestAnimationFrame(() => focusFirstError(document));
    } finally {
      setBusy(false);
    }
  }
  return (
    <AdminPage
      title={title}
      {...(!singleton ? { back: { href: base, label: 'Collection' } } : {})}
      actions={
        kind === 'event' ? (
          <ButtonLink href="/admin/assets" newTab>
            Manage files
          </ButtonLink>
        ) : undefined
      }
    >
      {entry && !dirty && (
        <div className={styles.actions}>
          <Preview enabled={enabled} path={previewPath} />
        </div>
      )}
      {warning && <Notice tone="warning">{warning}</Notice>}
      <fieldset className={styles.stack} disabled={busy}>
        <Fields
          key={entry?.version ?? 0}
          value={data}
          isNew={!entry}
          schema={schema}
          choices={choices}
          onChange={(v) => {
            setData(v);
            setDirty(true);
          }}
          errors={errors}
        />
      </fieldset>
      {entry && (
        <div className={styles.actions}>
          {entry.published && (
            <Button variant="danger" aria-disabled={busy || dirty} onClick={() => setQuestion('unpublish')}>
              Unpublish
            </Button>
          )}
          {entry.published && entry.draft && (
            <Button variant="danger" aria-disabled={busy || dirty} onClick={() => setQuestion('discard')}>
              Discard draft
            </Button>
          )}
          {!singleton && (
            <Button variant="danger" aria-disabled={busy || dirty} onClick={() => setQuestion('delete')}>
              Delete entry
            </Button>
          )}
        </div>
      )}
      <Toolbar
        label="Changes"
        status={
          <div role="status">
            {problem ? (
              <Notice tone="error">{problem}</Notice>
            ) : dirty ? (
              'Unsaved changes'
            ) : (
              <StatusBadge status={status} />
            )}
          </div>
        }
      >
        {dirty && (
          <Button
            aria-disabled={busy}
            onClick={() => {
              setData(stored ?? blank(schema));
              setDirty(false);
              setErrors({});
              setProblem('');
            }}
          >
            Reset edits
          </Button>
        )}
        {entry?.draft && !dirty ? (
          <Button variant="primary" busy={busy} onClick={() => run('publish')}>
            Publish
          </Button>
        ) : (
          <Button
            variant="primary"
            aria-disabled={!dirty}
            busy={busy}
            onClick={() => run(entry ? 'save' : 'create')}
          >
            Save draft
          </Button>
        )}
      </Toolbar>
      {question && entry && (
        <ConfirmDialog
          open
          title={labels[question] + '?'}
          confirmLabel={labels[question]}
          {...(question === 'delete' ? { typeToConfirm: entry.slug } : {})}
          onClose={() => setQuestion(null)}
          onConfirm={() => run(question)}
        >
          {question === 'delete'
            ? 'Both versions will be removed. Links to this entry will disappear.'
            : question === 'discard'
              ? 'Only the published version will remain.'
              : singleton
                ? 'The original portfolio text will be shown. Your latest text stays in drafts.'
                : 'Visitors will no longer see this entry. Your latest text stays in drafts.'}
        </ConfirmDialog>
      )}
    </AdminPage>
  );
}
