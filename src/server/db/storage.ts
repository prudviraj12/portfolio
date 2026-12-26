import 'server-only';
import { sql } from 'drizzle-orm';
import { seedEmptyDatabase } from '../content/seed';
import { env } from '../env';
import { openPglite, openPostgres } from './drivers';
import { describeDatabaseError, errorCode, NeedsMigrationError } from './errors';
import { FolderInUseError } from './folder-lock';
import { storageHolder, type StorageSlot } from './holder';
import type { Database, OpenStorage, StorageDriver } from './types';

export interface StorageStatus {
  available: boolean;
  driver: StorageDriver;
  /** Why storage is unavailable, in words that are safe to show to the owner. Null when it works. */
  reason: string | null;
}

/** How long a failure is believed before the next request tries again. */
const RETRY_AFTER_MS = 10_000;

const chosenDriver = (): StorageDriver => (env.databaseUrl === null ? 'pglite' : 'postgresql');

/** EEXIST and ENOTDIR mean that a file is where the folder should be. */
const FOLDER_CODES = new Set(['EACCES', 'EEXIST', 'ENOENT', 'ENOSPC', 'ENOTDIR', 'EPERM', 'EROFS']);

/** Turns an error into a sentence without host names, user names or paths. */
function explain(error: unknown): string {
  if (error instanceof FolderInUseError) return 'Another process is using the local database folder.';
  if (error instanceof NeedsMigrationError) {
    return 'The database is missing the newest tables. Run npm run db:migrate.';
  }
  const code = errorCode(error);
  if (chosenDriver() === 'pglite') {
    return code !== null && FOLDER_CODES.has(code)
      ? 'The folder in DATA_DIR cannot be written.'
      : 'The local database could not be opened.';
  }
  if (code === '28P01' || code === '28000') return 'PostgreSQL refused the sign-in details in DATABASE_URL.';
  if (code === '3D000') return 'The database named in DATABASE_URL does not exist.';
  return 'PostgreSQL did not answer at the address in DATABASE_URL.';
}

/** Lets an open database finish its work when the process is asked to stop. */
function closeOnExit(storage: OpenStorage): void {
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      /* Next.js ends the process itself. In a script nobody else would, because listening cancels the default. */
      const nobodyElse = process.listenerCount(signal) === 0;
      void closeStorage(storage).finally(() => {
        if (nobodyElse) process.exit(signal === 'SIGINT' ? 130 : 143);
      });
    });
  }
}

async function openAndSeed(): Promise<OpenStorage> {
  const url = env.databaseUrl;
  const storage = url === null ? await openPglite(env.databaseDir) : await openPostgres(url, env.autoMigrate);
  try {
    await seedEmptyDatabase(storage.db);
  } catch (error) {
    /* Pages fall back to the seed text by themselves, so an unseeded database is still worth having. */
    console.error(`[storage] The starting content could not be written: ${describeDatabaseError(error)}`);
  }
  return storage;
}

function startOpening(
  holder: { slot: StorageSlot },
  failedBefore: string | null,
): Promise<OpenStorage | null> {
  const attempt = openAndSeed().then(
    async (storage) => {
      if (holder.slot.state === 'closed') {
        await storage.close();
        return null;
      }
      holder.slot = { state: 'open', storage };
      closeOnExit(storage);
      return storage;
    },
    (error: unknown) => {
      const reason = explain(error);
      console.warn(`[storage] Storage is unavailable. ${reason} ${describeDatabaseError(error)}`);
      holder.slot = { state: 'failed', reason, retryAt: Date.now() + RETRY_AFTER_MS };
      return null;
    },
  );
  holder.slot = { state: 'opening', attempt, failedBefore };
  return attempt;
}

/**
 * Everybody waits for the first attempt, because what it finds decides what visitors may see. After a failure
 * nobody waits any more: the next attempts run in the background while storage counts as absent.
 */
async function currentStorage(): Promise<OpenStorage | null> {
  if (env.isBuilding) return null;
  const holder = storageHolder();
  const { slot } = holder;
  switch (slot.state) {
    case 'open':
      return slot.storage;
    case 'opening':
      return slot.failedBefore === null ? slot.attempt : null;
    case 'closed':
      return null;
    case 'failed':
      if (Date.now() >= slot.retryAt) void startOpening(holder, slot.reason);
      return null;
    case 'idle':
      return startOpening(holder, null);
  }
}

function whyAbsent({ slot }: { slot: StorageSlot }): string {
  if (slot.state === 'failed') return slot.reason;
  if (slot.state === 'opening') return slot.failedBefore ?? 'Storage is still opening.';
  return 'The site is shutting down.';
}

/**
 * The database, or null when there is none. Callers must handle null: the public site works without storage.
 * PGlite has a single connection, so inside `db.transaction()` use only the transaction it hands you.
 */
export async function getDb(): Promise<Database | null> {
  return (await currentStorage())?.db ?? null;
}

/** Whether storage works right now. Asks the database instead of trusting an earlier success. */
export async function storageStatus(): Promise<StorageStatus> {
  const driver = chosenDriver();
  if (env.isBuilding) {
    return { available: false, driver, reason: 'Storage is not used while the site is built.' };
  }
  const storage = await currentStorage();
  if (storage === null) return { available: false, driver, reason: whyAbsent(storageHolder()) };
  try {
    await storage.db.execute(sql`select 1`);
    return { available: true, driver: storage.driver, reason: null };
  } catch (error) {
    return { available: false, driver: storage.driver, reason: explain(error) };
  }
}

/** Closes the open database for good. For scripts and for the end of the process. */
export async function closeStorage(storage?: OpenStorage): Promise<void> {
  const holder = storageHolder();
  const open = storage ?? (holder.slot.state === 'open' ? holder.slot.storage : null);
  holder.slot = { state: 'closed' };
  try {
    await open?.close();
  } catch (error) {
    console.error(`[storage] The database did not close cleanly: ${describeDatabaseError(error)}`);
  }
}
