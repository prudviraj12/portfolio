import { notFound } from 'next/navigation';
import { COLLECTIONS, type CollectionKind } from '@/content/schema';
import { requireOwnerPage } from '@/server/auth';
import { listEntries } from '@/server/content/repository';
import { Collection } from '@/features/admin/editor/Collection';
import { currentEntry } from '@/features/admin/shell/places';
import { AdminPage, ButtonLink, publishState } from '@/features/admin/ui';

export default async function CollectionPage({ params }: { params: Promise<{ kind: string }> }) {
  await requireOwnerPage();
  const { kind: key } = await params;
  if (!Object.hasOwn(COLLECTIONS, key)) notFound();
  const kind = key as CollectionKind;
  const path = '/admin/content/' + kind;
  const title = currentEntry(path)?.label ?? kind;
  const entries = (await listEntries(kind)).map((entry) => {
    const text = entry.draft ?? entry.published;
    return {
      slug: entry.slug,
      name: text && 'name' in text ? text.name : (text?.title ?? entry.slug),
      status: publishState(entry),
    };
  });
  return (
    <AdminPage
      width="wide"
      title={title}
      lead="Open an entry to edit a draft. Changes to order appear immediately."
      actions={
        <ButtonLink variant="primary" href={path + '/_new'}>
          Add entry
        </ButtonLink>
      }
    >
      <Collection key={kind} initial={entries} kind={kind} />
    </AdminPage>
  );
}
