import 'server-only';
import { sql, type AnyColumn } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
/* A relative path, because drizzle-kit loads this file without the @ alias. */
import { CONTENT_SCHEMAS, type ContentKind } from '../../content/schema';

const CONTENT_KINDS = Object.keys(CONTENT_SCHEMAS) as [ContentKind, ...ContentKind[]];
export const CONTENT_ORIGINS = ['seed', 'owner'] as const;
export const MESSAGE_STATUSES = ['unread', 'read', 'archived'] as const;
export const MESSAGE_DELIVERIES = ['saved', 'delivered', 'failed', 'not-configured'] as const;
export const STAT_ORIGINS = ['api', 'import'] as const;

const moment = (name: string) => timestamp(name, { withTimezone: true });

/** `column in ('a', 'b')`. The values are constants from this repository, never input. */
const oneOf = (column: AnyColumn, values: readonly string[]) =>
  sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(', '))})`;

/**
 * One editable piece of the site. `draft` holds changes nobody else can see, `published` is what visitors get.
 * A row with `deleted_at` is a tombstone: it stays so that the seed never brings the entry back.
 */
export const contentEntry = pgTable(
  'content_entry',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    kind: text('kind', { enum: CONTENT_KINDS }).notNull(),
    slug: text('slug').notNull(),
    position: integer('position').default(0).notNull(),
    draft: jsonb('draft').$type<unknown>(),
    published: jsonb('published').$type<unknown>(),
    /** Goes up with every change to the text, so two open editors cannot overwrite each other. */
    version: integer('version').default(1).notNull(),
    origin: text('origin', { enum: CONTENT_ORIGINS }).default('owner').notNull(),
    createdAt: moment('created_at').defaultNow().notNull(),
    updatedAt: moment('updated_at').defaultNow().notNull(),
    publishedAt: moment('published_at'),
    deletedAt: moment('deleted_at'),
  },
  (table) => [
    unique('content_entry_kind_slug_key').on(table.kind, table.slug),
    index('content_entry_kind_position_idx').on(table.kind, table.position),
    check('content_entry_kind_check', oneOf(table.kind, CONTENT_KINDS)),
    check('content_entry_origin_check', oneOf(table.origin, CONTENT_ORIGINS)),
    check('content_entry_text_check', sql`${table.draft} is not null or ${table.published} is not null`),
  ],
);

/** An uploaded file. The bytes live in private storage under `storage_key`, never in the database. */
export const asset = pgTable(
  'asset',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    kind: text('kind').notNull(),
    filename: text('filename').notNull(),
    mime: text('mime').notNull(),
    bytes: integer('bytes').notNull(),
    sha256: text('sha256').notNull(),
    width: integer('width'),
    height: integer('height'),
    alt: text('alt'),
    storageKey: text('storage_key').notNull().unique('asset_storage_key_key'),
    previewKey: text('preview_key'),
    createdAt: moment('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('asset_sha256_idx').on(table.sha256),
    check('asset_bytes_check', sql`${table.bytes} > 0`),
    check('asset_sha256_check', sql`${table.sha256} ~ '^[0-9a-f]{64}$'`),
  ],
);

/** A contact message. `delivery` is about the notification email; the row itself means the message is safe. */
export const message = pgTable(
  'message',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    purpose: text('purpose').notNull(),
    body: text('body').notNull(),
    status: text('status', { enum: MESSAGE_STATUSES }).default('unread').notNull(),
    delivery: text('delivery', { enum: MESSAGE_DELIVERIES }).default('saved').notNull(),
    idempotencyKey: text('idempotency_key').notNull().unique('message_idempotency_key_key'),
    contentHash: text('content_hash').notNull(),
    createdAt: moment('created_at').defaultNow().notNull(),
    readAt: moment('read_at'),
    archivedAt: moment('archived_at'),
    deliveredAt: moment('delivered_at'),
  },
  (table) => [
    index('message_status_created_idx').on(table.status, table.createdAt),
    index('message_content_hash_idx').on(table.contentHash, table.createdAt),
    check('message_status_check', oneOf(table.status, MESSAGE_STATUSES)),
    check('message_delivery_check', oneOf(table.delivery, MESSAGE_DELIVERIES)),
  ],
);

/** Counters for `consume()`. Keys hold a keyed hash of the client address, never the address. */
export const rateLimitBucket = pgTable(
  'rate_limit_bucket',
  {
    key: text('key').primaryKey(),
    count: integer('count').notNull(),
    resetAt: moment('reset_at').notNull(),
  },
  (table) => [index('rate_limit_bucket_reset_idx').on(table.resetAt)],
);

/** The last good copy of public statistics, and what happened the last time they were asked for. */
export const externalStat = pgTable(
  'external_stat',
  {
    source: text('source').primaryKey(),
    data: jsonb('data').$type<unknown>(),
    origin: text('origin', { enum: STAT_ORIGINS }).default('api').notNull(),
    /** When `data` was last replaced. Null until the first success. */
    fetchedAt: moment('fetched_at'),
    /** When the source was last asked, successfully or not. */
    checkedAt: moment('checked_at'),
    etag: text('etag'),
    status: text('status'),
    message: text('message'),
  },
  (table) => [check('external_stat_origin_check', oneOf(table.origin, STAT_ORIGINS))],
);

/** Totals per calendar day. There is no row per visit and nothing about the visitor. */
export const analyticsDaily = pgTable(
  'analytics_daily',
  {
    day: date('day', { mode: 'string' }).notNull(),
    path: text('path').notNull(),
    event: text('event').notNull(),
    count: integer('count').default(0).notNull(),
  },
  (table) => [
    primaryKey({ name: 'analytics_daily_pkey', columns: [table.day, table.path, table.event] }),
    check('analytics_daily_count_check', sql`${table.count} >= 0`),
  ],
);
