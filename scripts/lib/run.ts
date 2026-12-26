import { loadEnvConfig } from '@next/env';
import { OwnerAccountError } from '@/server/auth/accounts';
import { describeFailure, isConnectionError, NeedsMigrationError } from '@/server/db/errors';
import { FolderInUseError } from '@/server/db/folder-lock';

/** A problem the script expected. Its message tells the person at the keyboard what to do. */
export class ScriptError extends Error {
  override name = 'ScriptError';
}

function explain(error: unknown): string {
  if (error instanceof ScriptError || error instanceof OwnerAccountError) return error.message;
  if (error instanceof FolderInUseError) {
    const who = error.pid === null ? 'another process' : `process ${error.pid}`;
    return [
      `The local database is in use by ${who}, most likely the running site.`,
      'Only one process at a time can open it, so nothing was read or changed.',
      '',
      '  1. Stop the site: press Ctrl+C in the window where it runs.',
      '  2. Run this command again.',
      '  3. Start the site again.',
    ].join('\n');
  }
  if (error instanceof NeedsMigrationError) {
    return 'The database is missing the newest tables. Run npm run db:migrate first.';
  }
  if (isConnectionError(error)) return 'PostgreSQL did not answer at the address in DATABASE_URL.';
  return `This did not work: ${describeFailure(error)}`;
}

const log = { info: () => undefined, error: () => console.error('A .env file could not be read.') };

/** Runs a command line tool with the same settings as the site, and turns errors into plain sentences. */
export async function run(main: () => Promise<void>): Promise<void> {
  /* The loader of Next.js itself, so that quotes and $ in .env files mean the same here and there. */
  loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production', log);
  try {
    await main();
  } catch (error) {
    console.error(explain(error));
    process.exitCode = 1;
  }
}
