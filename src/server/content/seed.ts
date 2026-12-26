import 'server-only';
import { and, eq, isNull, notInArray } from 'drizzle-orm';
import {
  COLLECTIONS,
  SINGLETONS,
  type CollectionKind,
  type ContentKind,
  type SiteContent,
  type SingletonKind,
} from '@/content/schema';
import { seedContent } from '@/content/seed';
import { contentEntry } from '../db/schema';
import type { Database } from '../db/types';

/** Every singleton is stored under this slug. */
export const SINGLETON_SLUG = 'main';

export const SINGLETON_KINDS = Object.keys(SINGLETONS) as SingletonKind[];
export const COLLECTION_KINDS = Object.keys(COLLECTIONS) as CollectionKind[];

/** Where each collection lives in `SiteContent`. */
export const COLLECTION_FIELDS = {
  project: 'projects',
  'skill-cluster': 'skills',
  event: 'events',
} as const satisfies Record<CollectionKind, keyof SiteContent>;

export interface SeedReport {
  kind: ContentKind;
  slug: string;
}

interface SeedEntry extends SeedReport {
  position: number;
  data: unknown;
}

function seedEntries(): SeedEntry[] {
  const singletons = SINGLETON_KINDS.map((kind) => ({
    kind,
    slug: SINGLETON_SLUG,
    position: 0,
    data: seedContent[kind],
  }));
  const collections = COLLECTION_KINDS.flatMap((kind) =>
    seedContent[COLLECTION_FIELDS[kind]].map((data, position) => ({ kind, slug: data.slug, position, data })),
  );
  return [...singletons, ...collections];
}

/** The approved text of one entry, or null when the seed has none with that slug. */
export function seedTextOf(kind: ContentKind, slug: string): unknown {
  return seedEntries().find((entry) => entry.kind === kind && entry.slug === slug)?.data ?? null;
}

/**
 * Adds seed entries that have no row yet, published straight away. A row that exists is never touched, whether
 * the owner edited it or deleted it, so this can run any number of times. The text is stored as it is: an entry
 * that does not fit its schema must not keep all the others out, and readers check every row anyway.
 */
export async function seedMissing(db: Database, kinds?: readonly ContentKind[]): Promise<SeedReport[]> {
  const wanted = seedEntries().filter((entry) => kinds === undefined || kinds.includes(entry.kind));
  if (wanted.length === 0) return [];
  const now = new Date();
  return db
    .insert(contentEntry)
    .values(
      wanted.map(({ kind, slug, position, data }) => ({
        kind,
        slug,
        position,
        published: data,
        origin: 'seed' as const,
        createdAt: now,
        updatedAt: now,
        publishedAt: now,
      })),
    )
    .onConflictDoNothing({ target: [contentEntry.kind, contentEntry.slug] })
    .returning({ kind: contentEntry.kind, slug: contentEntry.slug });
}

/** A starting text that has changed since it was first given out, and what it used to say. */
interface Rewording {
  field: readonly string[];
  was: string;
}

interface Renewal extends SeedReport {
  /** Names the marker row, so it must never change or be used again. */
  name: string;
  rewordings: readonly Rewording[];
}

const RENEWALS: readonly Renewal[] = [
  {
    name: 'renewed-selected-work',
    kind: 'copy',
    slug: SINGLETON_SLUG,
    rewordings: [
      { field: ['projects', 'title'], was: 'Six projects' },
      {
        field: ['projects', 'introduction'],
        was: 'Each one starts from a problem you can describe in a sentence. Pick a face.',
      },
    ],
  },
];

const MARKERS = RENEWALS.map(({ name }) => name);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const valueAt = (data: unknown, field: readonly string[]): unknown =>
  field.reduce<unknown>((value, key) => (isRecord(value) ? value[key] : undefined), data);

function withValue(data: unknown, [key, ...rest]: readonly string[], value: unknown): unknown {
  if (key === undefined) return value;
  return isRecord(data) ? { ...data, [key]: withValue(data[key], rest, value) } : data;
}

/** The stored text with every former starting text in it brought up to date. The same object if there was none. */
function reworded(stored: unknown, { kind, slug, rewordings }: Renewal): unknown {
  const current = seedTextOf(kind, slug);
  return rewordings.reduce(
    (text, { field, was }) =>
      valueAt(text, field) === was ? withValue(text, field, valueAt(current, field)) : text,
    stored,
  );
}

/**
 * Brings starting texts up to date that were stored by an older version of the site. Only a value that still says
 * exactly what the old starting text said is replaced, in the draft as well, or publishing that would bring the old
 * one back. Everything else in the entry stays as it is, so whatever the owner wrote is safe.
 *
 * Each renewal happens once per database. An entry without any text, marked as deleted, remembers it: nobody reads
 * those, they travel with every backup, and two servers that start together cannot both add it. If the owner prefers
 * the old words and writes them again, they stay.
 */
export async function renewSeedTexts(db: Database): Promise<SeedReport[]> {
  const renewed: SeedReport[] = [];
  for (const renewal of RENEWALS) {
    const { name, kind, slug } = renewal;
    await db.transaction(async (tx) => {
      const now = new Date();
      const [first] = await tx
        .insert(contentEntry)
        .values({
          kind,
          slug: name,
          draft: {},
          origin: 'seed',
          createdAt: now,
          updatedAt: now,
          deletedAt: now,
        })
        .onConflictDoNothing({ target: [contentEntry.kind, contentEntry.slug] })
        .returning({ id: contentEntry.id });
      if (!first) return;
      const [row] = await tx
        .select()
        .from(contentEntry)
        .where(and(eq(contentEntry.kind, kind), eq(contentEntry.slug, slug), isNull(contentEntry.deletedAt)))
        .for('update');
      if (!row) return;
      const draft = reworded(row.draft, renewal);
      const published = reworded(row.published, renewal);
      if (draft === row.draft && published === row.published) return;
      /* A new version, so that an editor that is still open cannot save the old words again without noticing. */
      await tx
        .update(contentEntry)
        .set({ draft, published, version: row.version + 1, updatedAt: now })
        .where(eq(contentEntry.id, row.id));
      renewed.push({ kind, slug });
    });
  }
  return renewed;
}

/**
 * Runs whenever a database is opened. An empty one gets all the starting content. Later, only a singleton that a
 * newer version of the site introduced is added: a new project or event appears on the public site, so that
 * waits for `npm run db:seed`. Starting texts that nobody edited follow the version of the site.
 */
export async function seedEmptyDatabase(db: Database): Promise<SeedReport[]> {
  const added = await addWhatIsNeeded(db);
  await renewSeedTexts(db);
  return added;
}

async function addWhatIsNeeded(db: Database): Promise<SeedReport[]> {
  const present = await db
    .selectDistinct({ kind: contentEntry.kind })
    .from(contentEntry)
    .where(notInArray(contentEntry.slug, MARKERS));
  if (present.length === 0) return seedMissing(db);
  const known = new Set<ContentKind>(present.map((row) => row.kind));
  return seedMissing(
    db,
    SINGLETON_KINDS.filter((kind) => !known.has(kind)),
  );
}
