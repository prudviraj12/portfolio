import 'server-only';
import { NeedsMigrationError } from './errors';
import { lockFolder } from './folder-lock';
import { countPendingMigrations, migratePostgres, migrationsFolder } from './migrations';
import * as schema from './schema';
import type { OpenStorage } from './types';

/* Each driver is loaded only when it is used: PGlite alone brings a whole PostgreSQL build with it. */

/** Opens the database folder on this computer, creating and migrating it as needed. */
export async function openPglite(folder: string): Promise<OpenStorage> {
  const lock = await lockFolder(folder);
  try {
    const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
      import('@electric-sql/pglite'),
      import('drizzle-orm/pglite'),
      import('drizzle-orm/pglite/migrator'),
    ]);
    const client = await PGlite.create({ dataDir: folder });
    try {
      const db = drizzle({ client, schema });
      await migrate(db, { migrationsFolder: migrationsFolder() });
      return {
        db,
        driver: 'pglite',
        async close() {
          try {
            if (!client.closed) await client.close();
          } finally {
            await lock.release();
          }
        },
      };
    } catch (error) {
      await client.close();
      throw error;
    }
  } catch (error) {
    await lock.release();
    throw error;
  }
}

/** Connects to PostgreSQL. Throws `NeedsMigrationError` when tables are missing and it may not add them. */
export async function openPostgres(connectionString: string, autoMigrate: boolean): Promise<OpenStorage> {
  const [{ Pool }, { drizzle }] = await Promise.all([import('pg'), import('drizzle-orm/node-postgres')]);
  const pool = new Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    statement_timeout: 15_000,
    allowExitOnIdle: true,
  });
  /* An idle connection that drops raises an event. Unhandled, it would stop the whole server. */
  pool.on('error', () =>
    console.warn('[storage] An idle PostgreSQL connection was closed. A new one will be made.'),
  );
  try {
    const db = drizzle({ client: pool, schema });
    if ((await countPendingMigrations(db)) > 0) {
      if (!autoMigrate) throw new NeedsMigrationError();
      await migratePostgres(connectionString);
    }
    return { db, driver: 'postgresql', close: () => pool.end() };
  } catch (error) {
    await pool.end();
    throw error;
  }
}
