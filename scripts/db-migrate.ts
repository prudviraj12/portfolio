import { countPendingMigrations, migratePostgres } from '@/server/db/migrations';
import { openPglite, openPostgres } from '@/server/db/drivers';
import { NeedsMigrationError } from '@/server/db/errors';
import { env } from '@/server/env';
import { databaseName } from './lib/database';
import { run } from './lib/run';

/** Creates or updates the tables. Safe to run at any time: migrations that are already applied are skipped. */
void run(async () => {
  const url = env.databaseUrl;
  if (url === null) {
    /* Opening the local database already migrates it. */
    const storage = await openPglite(env.databaseDir);
    await storage.close();
  } else {
    await migratePostgres(url);
    const storage = await openPostgres(url, false);
    const pending = await countPendingMigrations(storage.db);
    await storage.close();
    if (pending > 0) throw new NeedsMigrationError();
  }
  console.log(`All tables are up to date in ${databaseName()}.`);
});
