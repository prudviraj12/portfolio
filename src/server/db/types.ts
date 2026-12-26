import 'server-only';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type * as schema from './schema';

/** The database as the rest of the site sees it. Which driver is behind it must not matter to anybody. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

/** What a transaction callback receives. Inside one, use only this and never the outer database. */
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export type StorageDriver = 'pglite' | 'postgresql';

export interface OpenStorage {
  db: Database;
  driver: StorageDriver;
  close(): Promise<void>;
}
