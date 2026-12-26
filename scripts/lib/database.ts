import { openPglite, openPostgres } from '@/server/db/drivers';
import type { OpenStorage } from '@/server/db/types';
import { env } from '@/server/env';

export const databaseName = (): string =>
  env.databaseUrl === null
    ? `the local database in ${env.dataDir}`
    : 'the PostgreSQL database in DATABASE_URL';

/**
 * Opens the database the site would use, without filling an empty one, and closes it afterwards. The local one is
 * migrated on the way. PostgreSQL is only migrated by `npm run db:migrate`.
 */
export async function withDatabase<T>(work: (storage: OpenStorage) => Promise<T>): Promise<T> {
  const url = env.databaseUrl;
  const storage = url === null ? await openPglite(env.databaseDir) : await openPostgres(url, false);
  try {
    return await work(storage);
  } finally {
    await storage.close();
  }
}
