import 'server-only';
import { and, asc, eq, inArray, isNotNull, isNull, sql, type SQL } from 'drizzle-orm';
import {
  CONTENT_SCHEMAS,
  isSingleton,
  type CollectionKind,
  type ContentKind,
  type ContentOf,
} from '@/content/schema';
import { getDb } from '../db';
import { asset, contentEntry } from '../db/schema';
import type { Database } from '../db/types';
import { fieldErrors, type FieldErrors } from '../http/errors';
import { EntryConflictError, EntryNotFoundError, InvalidContentError, StorageAbsentError } from './errors';
import { invalidatePublishedContent } from './published';
import { findBrokenReferences, type KnownTargets, type ReferenceWarning } from './references';
import { SINGLETON_SLUG } from './seed';

/**
 * Reads and writes the editable content. Every function checks the text against `CONTENT_SCHEMAS`, throws the
 * typed errors below, and refreshes what visitors see. It does not check who is asking: call it only from a
 * handler made with `adminRoute`, a page that called `requireOwnerPage`, or a script.
 */

export { EntryConflictError, EntryNotFoundError, InvalidContentError, StorageAbsentError } from './errors';
export type { ReferenceWarning } from './references';

export interface Entry<K extends ContentKind = ContentKind> {
  kind: K;
  slug: string;
  position: number;
  /** Send this back when saving. It proves the editor was looking at the newest text. */
  version: number;
  /** `seed` until the owner changes anything about the entry. */
  origin: 'seed' | 'owner';
  /** Changes nobody else can see yet. Null when there are none. */
  draft: ContentOf<K> | null;
  /** What visitors see. Null when the entry is not published. */
  published: ContentOf<K> | null;
  /**
   * Fields that do not fit the current format, for text stored by an older version of the site. The text above
   * is then shown as stored, and it cannot be published before these are fixed.
   */
  problems: FieldErrors | null;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
}

export interface SavedEntry<K extends ContentKind = ContentKind> {
  entry: Entry<K>;
  /** References to things that do not exist or are not published. Saving is still allowed. */
  warnings: ReferenceWarning[];
}

type Row = typeof contentEntry.$inferSelect;

async function requireDb(): Promise<Database> {
  const db = await getDb();
  if (db === null) throw new StorageAbsentError();
  return db;
}

const nextVersion = sql`${contentEntry.version} + 1`;

const isEntry = (kind: ContentKind, slug: string): SQL | undefined =>
  and(eq(contentEntry.kind, kind), eq(contentEntry.slug, slug), isNull(contentEntry.deletedAt));

function toEntry<K extends ContentKind>(kind: K, row: Row): Entry<K> {
  const check = CONTENT_SCHEMAS[kind].safeParse(row.draft ?? row.published);
  return {
    kind,
    slug: row.slug,
    position: row.position,
    version: row.version,
    origin: row.origin,
    draft: row.draft as ContentOf<K> | null,
    published: row.published as ContentOf<K> | null,
    problems: check.success ? null : fieldErrors(check.error),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    publishedAt: row.publishedAt,
  };
}

/** Checks a text and returns it in its stored form. For collections the slug inside must match the address. */
function validate<K extends ContentKind>(kind: K, data: unknown, slug?: string): ContentOf<K> {
  const result = CONTENT_SCHEMAS[kind].safeParse(data);
  if (!result.success) throw new InvalidContentError(fieldErrors(result.error));
  if (slug !== undefined && 'slug' in result.data && result.data.slug !== slug) {
    throw new InvalidContentError({
      slug: 'The address of an existing entry cannot change. Links to it would break.',
    });
  }
  return result.data as ContentOf<K>;
}

async function findRow(db: Database, kind: ContentKind, slug: string): Promise<Row> {
  const [row] = await db.select().from(contentEntry).where(isEntry(kind, slug)).limit(1);
  if (!row) throw new EntryNotFoundError();
  return row;
}

/** Refuses when the caller was looking at an older version than the stored one. */
function assertVersion(row: Row, expectedVersion: number | undefined): void {
  if (expectedVersion !== undefined && expectedVersion !== row.version) throw new EntryConflictError();
}

type Change = Partial<Pick<Row, 'draft' | 'published' | 'publishedAt' | 'deletedAt'>>;

/** Changes an entry only if it still has the given version, in one statement, so two writers cannot both win. */
async function change(
  db: Database,
  kind: ContentKind,
  slug: string,
  version: number,
  values: Change,
): Promise<Row> {
  const [row] = await db
    .update(contentEntry)
    .set({ ...values, origin: 'owner', version: nextVersion, updatedAt: new Date() })
    .where(and(isEntry(kind, slug), eq(contentEntry.version, version)))
    .returning();
  invalidatePublishedContent();
  if (row) return row;
  await findRow(db, kind, slug);
  throw new EntryConflictError();
}

async function knownTargets(db: Database): Promise<KnownTargets> {
  const [rows, assets] = await Promise.all([
    db
      .select({
        kind: contentEntry.kind,
        slug: contentEntry.slug,
        text: sql<unknown>`case when ${contentEntry.kind} = 'skill-cluster' then coalesce(${contentEntry.draft}, ${contentEntry.published}) end`,
        isPublished: sql<boolean>`${contentEntry.published} is not null`,
      })
      .from(contentEntry)
      .where(isNull(contentEntry.deletedAt)),
    db.select({ id: asset.id }).from(asset),
  ]);
  const projects = new Map(
    rows.filter((row) => row.kind === 'project').map((row) => [row.slug, row.isPublished]),
  );
  const skills = rows.flatMap((row) => {
    const cluster = CONTENT_SCHEMAS['skill-cluster'].safeParse(row.text);
    return cluster.success ? cluster.data.items.map((item) => item.id) : [];
  });
  return { projects, skills: new Set(skills), assets: new Set(assets.map((row) => row.id)) };
}

async function saved<K extends ContentKind>(db: Database, kind: K, row: Row): Promise<SavedEntry<K>> {
  const entry = toEntry(kind, row);
  const text = entry.draft ?? entry.published;
  const warnings =
    text === null || entry.problems !== null ? [] : findBrokenReferences(kind, text, await knownTargets(db));
  return { entry, warnings };
}

/** All entries of a kind in display order, published or not. Deleted ones are left out. */
export async function listEntries<K extends ContentKind>(kind: K): Promise<Entry<K>[]> {
  const db = await requireDb();
  const rows = await db
    .select()
    .from(contentEntry)
    .where(and(eq(contentEntry.kind, kind), isNull(contentEntry.deletedAt)))
    .orderBy(asc(contentEntry.position), asc(contentEntry.slug));
  return rows.map((row) => toEntry(kind, row));
}

/** One entry with its draft. Singletons live under the slug `main`. */
export async function getEntry<K extends ContentKind>(
  kind: K,
  slug: string = SINGLETON_SLUG,
): Promise<Entry<K>> {
  return toEntry(kind, await findRow(await requireDb(), kind, slug));
}

/** Adds an unpublished entry at the end of its collection. The slug of a deleted entry may be used again. */
export async function createEntry<K extends CollectionKind>(kind: K, data: unknown): Promise<SavedEntry<K>> {
  const db = await requireDb();
  const text = validate(kind, data);
  const now = new Date();
  const [row] = await db
    .insert(contentEntry)
    .values({
      kind,
      slug: text.slug,
      position: sql`(select coalesce(max(${contentEntry.position}), -1) + 1 from ${contentEntry} where ${contentEntry.kind} = ${kind})`,
      draft: text,
      origin: 'owner',
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [contentEntry.kind, contentEntry.slug],
      set: {
        draft: sql`excluded.draft`,
        published: null,
        publishedAt: null,
        deletedAt: null,
        position: sql`excluded.position`,
        origin: 'owner',
        version: nextVersion,
        createdAt: now,
        updatedAt: now,
      },
      setWhere: isNotNull(contentEntry.deletedAt),
    })
    .returning();
  if (!row) throw new EntryConflictError(`"${text.slug}" is already used. Choose a different address.`);
  invalidatePublishedContent();
  return saved(db, kind, row);
}

/** Stores changes without showing them to visitors. */
export async function saveDraft<K extends ContentKind>(
  kind: K,
  slug: string,
  data: unknown,
  expectedVersion: number,
): Promise<SavedEntry<K>> {
  const db = await requireDb();
  const draft = validate(kind, data, slug);
  return saved(db, kind, await change(db, kind, slug, expectedVersion, { draft }));
}

/** Shows the draft to visitors. Without a draft there is nothing to do, and the entry is returned unchanged. */
export async function publish<K extends ContentKind>(
  kind: K,
  slug: string,
  expectedVersion?: number,
): Promise<SavedEntry<K>> {
  const db = await requireDb();
  const row = await findRow(db, kind, slug);
  assertVersion(row, expectedVersion);
  if (row.draft === null) return saved(db, kind, row);
  const published = validate(kind, row.draft, slug);
  if ('certificates' in published && published.certificates.length) {
    const ids = [...new Set(published.certificates.map((certificate) => certificate.assetId))];
    const updated = await db.transaction(async (tx) => {
      // Coordinate publication with deletion of private media.
      const found = await tx.select({ id: asset.id }).from(asset).where(inArray(asset.id, ids)).for('share');
      if (found.length !== ids.length)
        throw new InvalidContentError({ certificates: 'Choose existing files before publishing.' });
      return change(tx, kind, slug, row.version, { published, draft: null, publishedAt: new Date() });
    });
    invalidatePublishedContent();
    return saved(db, kind, updated);
  }
  return saved(
    db,
    kind,
    await change(db, kind, slug, row.version, { published, draft: null, publishedAt: new Date() }),
  );
}

/**
 * Takes an entry off the public site and keeps its text as a draft. A collection entry disappears. A singleton
 * goes back to the approved seed text, because the site cannot be shown without it.
 */
export async function unpublish<K extends ContentKind>(
  kind: K,
  slug: string,
  expectedVersion?: number,
): Promise<SavedEntry<K>> {
  const db = await requireDb();
  const row = await findRow(db, kind, slug);
  assertVersion(row, expectedVersion);
  if (row.published === null) return saved(db, kind, row);
  return saved(
    db,
    kind,
    await change(db, kind, slug, row.version, {
      draft: row.draft ?? row.published,
      published: null,
      publishedAt: null,
    }),
  );
}

/** Throws the draft away and returns to the published text. */
export async function discardDraft<K extends ContentKind>(
  kind: K,
  slug: string,
  expectedVersion?: number,
): Promise<SavedEntry<K>> {
  const db = await requireDb();
  const row = await findRow(db, kind, slug);
  assertVersion(row, expectedVersion);
  if (row.draft === null) return saved(db, kind, row);
  if (row.published === null) {
    throw new InvalidContentError({}, 'This is not published, so there is no other version to go back to.');
  }
  return saved(db, kind, await change(db, kind, slug, row.version, { draft: null }));
}

/** Puts a collection in the given order. The list must name every entry exactly once. Visible at once. */
export async function reorder<K extends CollectionKind>(
  kind: K,
  slugs: readonly string[],
): Promise<Entry<K>[]> {
  const db = await requireDb();
  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: contentEntry.id, slug: contentEntry.slug })
      .from(contentEntry)
      .where(and(eq(contentEntry.kind, kind), isNull(contentEntry.deletedAt)))
      .for('update');
    const ids = new Map(rows.map((row) => [row.slug, row.id]));
    const isSameList = new Set(slugs).size === slugs.length && slugs.length === ids.size;
    if (!isSameList || !slugs.every((slug) => ids.has(slug))) {
      throw new EntryConflictError('The list changed somewhere else. Reload it, then sort it again.');
    }
    /* The version stays: it protects the text, and the text did not change. */
    for (const [position, slug] of slugs.entries()) {
      await tx
        .update(contentEntry)
        .set({ position })
        .where(and(eq(contentEntry.kind, kind), eq(contentEntry.slug, slug)));
    }
  });
  invalidatePublishedContent();
  return listEntries(kind);
}

export interface DeleteResult {
  /** Other entries that still point at the deleted one. Visitors will not see those links. */
  warnings: { kind: ContentKind; slug: string; path: string }[];
}

/**
 * Removes a collection entry for good. `repeatSlug` is what the person typed to confirm and must equal the slug.
 * The row stays behind as a marker, so that the seed never brings the entry back. Its text does not: the owner may
 * be deleting it for a reason, and it would live on in every backup. The table wants one text to be there, so the
 * draft becomes an empty object.
 */
export async function deleteEntry(
  kind: ContentKind,
  slug: string,
  repeatSlug: string,
  expectedVersion?: number,
): Promise<DeleteResult> {
  if (isSingleton(kind)) {
    throw new InvalidContentError({}, 'This part of the site can be edited or unpublished, but not deleted.');
  }
  if (repeatSlug !== slug) throw new InvalidContentError({ repeatSlug: `Type ${slug} to confirm.` });
  const db = await requireDb();
  const row = await findRow(db, kind, slug);
  assertVersion(row, expectedVersion);
  await change(db, kind, slug, row.version, {
    deletedAt: new Date(),
    draft: {},
    published: null,
    publishedAt: null,
  });
  return { warnings: kind === 'project' ? await findPointersTo(db, slug) : [] };
}

/** Entries whose newest text names this project. */
async function findPointersTo(db: Database, project: string): Promise<DeleteResult['warnings']> {
  const known = await knownTargets(db);
  const rows = await db.select().from(contentEntry).where(isNull(contentEntry.deletedAt));
  return rows.flatMap((row) => {
    const text = CONTENT_SCHEMAS[row.kind].safeParse(row.draft ?? row.published);
    if (!text.success) return [];
    return findBrokenReferences(row.kind, text.data as ContentOf<typeof row.kind>, known)
      .filter((warning) => warning.to === 'project' && warning.target === project)
      .map(({ path }) => ({ kind: row.kind, slug: row.slug, path }));
  });
}
