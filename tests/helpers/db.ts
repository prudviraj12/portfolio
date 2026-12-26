import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { invalidatePublishedContent } from '@/server/content/published';
import { storageHolder } from '@/server/db/holder';
import { migrationsFolder } from '@/server/db/migrations';
import * as schema from '@/server/db/schema';
import type { Database } from '@/server/db/types';

export interface TestDatabase {
  db: Database;
  /** Makes `getDb()` answer with this database. It already does after `createTestDatabase()`. */
  connect(): void;
  /** Makes `getDb()` answer null, as if storage were missing. */
  disconnect(): void;
  /** Deletes every row and forgets cached content. Much faster than a new database for every test. */
  empty(): Promise<void>;
  close(): Promise<void>;
}

/** Forgets what `getContent()` remembers, including the last good copy it keeps for emergencies. */
export function forgetPublishedContent(): void {
  const name = Symbol.for('portfolio.published-content');
  const cache = (globalThis as Record<symbol, { lastGood: unknown } | undefined>)[name];
  if (cache) cache.lastGood = null;
  invalidatePublishedContent();
}

/**
 * Opens a real PostgreSQL in memory with the newest tables and hands it to `getDb()`. It starts empty: call
 * `seedMissing(db)` for the starting content. Opening takes a few seconds, so do it once per file.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  const client = await PGlite.create();
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: migrationsFolder() });
  const close = () => client.close();

  const database: TestDatabase = {
    db,
    connect() {
      storageHolder().slot = { state: 'open', storage: { db, driver: 'pglite', close } };
      forgetPublishedContent();
    },
    disconnect() {
      storageHolder().slot = { state: 'failed', reason: 'This test has no database.', retryAt: Infinity };
      forgetPublishedContent();
    },
    async empty() {
      await db.execute(sql`
        truncate content_entry, asset, message, rate_limit_bucket, external_stat, analytics_daily,
          "user", session, account, verification
      `);
      forgetPublishedContent();
    },
    async close() {
      database.disconnect();
      await close();
    },
  };
  database.connect();
  return database;
}
