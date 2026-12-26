import 'server-only';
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

/**
 * Runs whenever a database is opened. An empty one gets all the starting content. Later, only a singleton that a
 * newer version of the site introduced is added: a new project or event appears on the public site, so that
 * waits for `npm run db:seed`.
 */
export async function seedEmptyDatabase(db: Database): Promise<SeedReport[]> {
  const present = await db.selectDistinct({ kind: contentEntry.kind }).from(contentEntry);
  if (present.length === 0) return seedMissing(db);
  const known = new Set<ContentKind>(present.map((row) => row.kind));
  return seedMissing(
    db,
    SINGLETON_KINDS.filter((kind) => !known.has(kind)),
  );
}
