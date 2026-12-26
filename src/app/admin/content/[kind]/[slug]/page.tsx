import { draftMode } from 'next/headers';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { CONTENT_SCHEMAS, isSingleton, type ContentKind } from '@/content/schema';
import { listFiles } from '@/server/assets';
import { requireOwnerPage } from '@/server/auth';
import { getEntry, listEntries, EntryNotFoundError } from '@/server/content/repository';
import { Editor } from '@/features/admin/editor/Editor';
import { currentEntry } from '@/features/admin/shell/places';
import type { Choices, Shape } from '@/features/admin/editor/Fields';

const paths: Record<ContentKind, string> = {
  event: '/achievements',
  project: '/projects',
  education: '/education',
  'skill-cluster': '/skills',
  availability: '/',
  profile: '/about',
  copy: '/',
  contact: '/contact',
};

async function choicesFor(kind: ContentKind): Promise<Choices> {
  const options: Choices = {};
  if (['education', 'event', 'skill-cluster'].includes(kind)) {
    options.project = (await listEntries('project')).map(({ draft, published, slug }) => ({
      value: slug,
      label: (draft ?? published)?.name ?? slug,
    }));
    options.projects = options.project;
  }
  if (kind === 'event')
    options.assetId = (await listFiles()).map((f) => ({
      value: f.id,
      label: f.filename + ' · ' + (f.alt ?? ''),
    }));
  if (kind === 'skill-cluster') {
    const names = new Map(
      (await listEntries(kind)).flatMap(
        (row) => (row.draft ?? row.published)?.items.map((i) => [i.id, i.name] as const) ?? [],
      ),
    );
    options.related = Array.from(names, ([value, label]) => ({ value, label }));
  }
  return options;
}
export default async function EntryPage({ params }: { params: Promise<{ kind: string; slug: string }> }) {
  await requireOwnerPage();
  const { kind: key, slug } = await params;
  if (!Object.hasOwn(CONTENT_SCHEMAS, key)) notFound();
  const kind = key as ContentKind;
  const singleton = isSingleton(kind);
  if (singleton && slug !== 'main') notFound();
  const entry =
    slug === '_new'
      ? null
      : await getEntry(kind, slug).catch((error) => {
          if (error instanceof EntryNotFoundError) notFound();
          throw error;
        });
  const title = currentEntry('/admin/content/' + kind + '/' + slug)?.label ?? kind;
  // Strip Zod's non-enumerable helpers before crossing the RSC boundary.
  const schema = JSON.parse(JSON.stringify(z.toJSONSchema(CONTENT_SCHEMAS[kind]))) as Shape;
  return (
    <Editor
      key={kind + '/' + slug}
      kind={kind}
      title={singleton ? title : entry ? title + ' / ' + slug : 'Add to ' + title.toLowerCase()}
      singleton={singleton}
      entry={entry}
      schema={schema}
      choices={await choicesFor(kind)}
      enabled={(await draftMode()).isEnabled}
      previewPath={kind === 'project' ? '/projects/' + slug : paths[kind]}
    />
  );
}
