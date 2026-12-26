import 'server-only';
import path from 'node:path';
import { max } from 'drizzle-orm';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { bigint, pgSchema } from 'drizzle-orm/pg-core';
import { errorCode } from './errors';
import type { Database } from './types';

/** Drizzle's own record of applied migrations. Declared here only to read it. */
const appliedMigration = pgSchema('drizzle').table('__drizzle_migrations', {
  createdAt: bigint('created_at', { mode: 'number' }),
});

const UNDEFINED_TABLE = '42P01';
const UNDEFINED_SCHEMA = '3F000';

/** Any fixed number works, as long as every deployment of this site uses the same one. */
const MIGRATION_LOCK = 7_318_204_551;

export const migrationsFolder = (): string => path.join(/* turbopackIgnore: true */ process.cwd(), 'drizzle');

async function latestApplied(db: Database): Promise<number> {
  try {
    const [row] = await db.select({ latest: max(appliedMigration.createdAt) }).from(appliedMigration);
    return Number(row?.latest ?? 0);
  } catch (error) {
    const code = errorCode(error);
    if (code === UNDEFINED_TABLE || code === UNDEFINED_SCHEMA) return 0;
    throw error;
  }
}

/** How many migrations this version of the site has that the database has not seen. */
export async function countPendingMigrations(db: Database): Promise<number> {
  const known = readMigrationFiles({ migrationsFolder: migrationsFolder() });
  const latest = await latestApplied(db);
  return known.filter((migration) => migration.folderMillis > latest).length;
}

/** Brings PostgreSQL up to date. Safe to start from several deployments at once: they take turns. */
export async function migratePostgres(connectionString: string): Promise<void> {
  const [{ Client }, { drizzle }, { migrate }] = await Promise.all([
    import('pg'),
    import('drizzle-orm/node-postgres'),
    import('drizzle-orm/node-postgres/migrator'),
  ]);
  const client = new Client({ connectionString, connectionTimeoutMillis: 10_000 });
  await client.connect();
  try {
    await client.query('select pg_advisory_lock($1)', [MIGRATION_LOCK]);
    await migrate(drizzle({ client }), { migrationsFolder: migrationsFolder() });
  } finally {
    /* Ending the connection also gives the lock back. */
    await client.end();
  }
}
