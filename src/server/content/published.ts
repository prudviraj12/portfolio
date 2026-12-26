import 'server-only';
import { asc, isNull } from 'drizzle-orm';
import {
  CONTENT_SCHEMAS,
  type CollectionKind,
  type ContentKind,
  type ContentOf,
  type SingletonKind,
  type SiteContent,
} from '@/content/schema';
import { seedContent } from '@/content/seed';
import { getDb } from '../db';
import { describeDatabaseError } from '../db/errors';
import { contentEntry } from '../db/schema';
import type { Database } from '../db/types';
import { withoutBrokenReferences } from './references';
import { seedTextOf } from './seed';

type Row = Pick<typeof contentEntry.$inferSelect, 'kind' | 'slug' | 'origin' | 'draft' | 'published'>;

/** Which stored texts may be shown, best one first. */
type Choose = (row: Row) => unknown[];

const publishedOnly: Choose = (row) => [row.published];
const draftFirst: Choose = (row) => [row.draft, row.published];

const FRESH_MS = 30_000;
/** After a failed read the last good copy is kept a little longer, so a dead database is not asked per request. */
const RETRY_MS = 5_000;

interface Cache {
  /** The newest content that was read successfully, however old. */
  lastGood: SiteContent | null;
  current: { content: SiteContent; until: number } | null;
  loading: Promise<SiteContent> | null;
  /** Goes up with every write, so a read that started before the write cannot fill the cache afterwards. */
  generation: number;
}

/** On globalThis because Next.js may load this module more than once in the same process. */
const store = globalThis as Record<symbol, unknown>;
const cache = (store[Symbol.for('portfolio.published-content')] ??= {
  lastGood: null,
  current: null,
  loading: null,
  generation: 0,
}) as Cache;

/** Entries already complained about, so that one broken row does not fill the log. */
const reported = new Set<string>();

function report(row: Row, consequence: string): void {
  const name = `${row.kind} "${row.slug}"`;
  if (reported.has(name)) return;
  reported.add(name);
  console.warn(`[content] The stored text of ${name} does not fit the current format. ${consequence}`);
}

/**
 * The best text of a row that fits its schema. An entry the owner never touched may have been stored by an older
 * version of the site, so its place is taken by the text this version comes with.
 */
function parse<K extends ContentKind>(kind: K, row: Row, choose: Choose): ContentOf<K> | null {
  const candidates = choose(row).filter((candidate) => candidate !== null);
  for (const candidate of candidates) {
    const result = CONTENT_SCHEMAS[kind].safeParse(candidate);
    if (result.success) return result.data as ContentOf<K>;
  }
  if (candidates.length === 0) return null;
  const seedText = row.origin === 'seed' ? seedTextOf(kind, row.slug) : null;
  report(row, seedText === null ? 'It is left out.' : 'The starting text is shown instead.');
  return seedText as ContentOf<K> | null;
}

function assemble(rows: Row[], choose: Choose): SiteContent {
  const all = <K extends ContentKind>(kind: K): ContentOf<K>[] =>
    rows
      .filter((row) => row.kind === kind)
      .map((row) => parse(kind, row, choose))
      .filter((data) => data !== null);
  const one = <K extends SingletonKind>(kind: K): ContentOf<K> =>
    all(kind)[0] ?? (seedContent[kind] as ContentOf<K>);
  const many = <K extends CollectionKind>(kind: K): ContentOf<K>[] => all(kind);

  return withoutBrokenReferences({
    profile: one('profile'),
    availability: one('availability'),
    contact: one('contact'),
    education: one('education'),
    copy: one('copy'),
    projects: many('project'),
    skills: many('skill-cluster'),
    events: many('event'),
  });
}

function readRows(db: Database): Promise<Row[]> {
  return db
    .select({
      kind: contentEntry.kind,
      slug: contentEntry.slug,
      origin: contentEntry.origin,
      draft: contentEntry.draft,
      published: contentEntry.published,
    })
    .from(contentEntry)
    .where(isNull(contentEntry.deletedAt))
    .orderBy(asc(contentEntry.position), asc(contentEntry.slug));
}

async function load(generation: number): Promise<SiteContent> {
  let content: SiteContent;
  let lifetime = FRESH_MS;
  try {
    const db = await getDb();
    if (db === null) {
      content = cache.lastGood ?? seedContent;
      lifetime = RETRY_MS;
    } else {
      content = assemble(await readRows(db), publishedOnly);
      if (generation === cache.generation) cache.lastGood = content;
    }
  } catch (error) {
    console.warn(`[content] Published content could not be read: ${describeDatabaseError(error)}`);
    content = cache.lastGood ?? seedContent;
    lifetime = RETRY_MS;
  }
  if (generation === cache.generation) cache.current = { content, until: Date.now() + lifetime };
  return content;
}

/** What visitors see. Never throws: without a working database it is the last good copy, or the seed. */
export function getPublishedContent(): Promise<SiteContent> {
  if (cache.current !== null && Date.now() < cache.current.until)
    return Promise.resolve(cache.current.content);
  if (cache.loading !== null) return cache.loading;
  const loading = load(cache.generation).finally(() => {
    if (cache.loading === loading) cache.loading = null;
  });
  cache.loading = loading;
  return loading;
}

/** Call after every write, so that the next page shows it. */
export function invalidatePublishedContent(): void {
  cache.generation += 1;
  cache.current = null;
  cache.loading = null;
  reported.clear();
}

/**
 * The site as it would look if every draft were published now. The caller must have checked that the request
 * comes from the owner. Never cached.
 */
export async function getDraftContent(): Promise<SiteContent> {
  try {
    const db = await getDb();
    if (db !== null) return assemble(await readRows(db), draftFirst);
  } catch (error) {
    console.warn(`[content] Drafts could not be read: ${describeDatabaseError(error)}`);
  }
  return getPublishedContent();
}
