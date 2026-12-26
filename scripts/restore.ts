import path from 'node:path';
import { parseArgs } from 'node:util';
import { env } from '@/server/env';
import { findExisting, readBackup, restoreBackup } from './lib/backup';
import { databaseName, withDatabase } from './lib/database';
import { askLine } from './lib/prompt';
import { run, ScriptError } from './lib/run';

const USAGE = [
  'npm run restore -- backups/<timestamp>             restore into an empty database',
  'npm run restore -- backups/<timestamp> --replace   delete what is there and restore, after asking',
].join('\n');

function readOptions(): { folder: string; replace: boolean } {
  try {
    const { values, positionals } = parseArgs({
      options: { replace: { type: 'boolean', default: false } },
      allowPositionals: true,
    });
    const [folder, ...rest] = positionals;
    if (folder !== undefined && rest.length === 0)
      return { folder: path.resolve(folder), replace: values.replace };
  } catch {
    /* An unknown option. The usage below answers that. */
  }
  throw new ScriptError(USAGE);
}

/** Puts a backup back. Never touches existing data without --replace and a typed confirmation. */
void run(async () => {
  const { folder, replace } = readOptions();
  const assets = env.assetStorage;
  if (!assets.ready)
    throw new ScriptError(`The file storage is not configured: ${assets.missing.join(', ')}.`);
  const files = assets.value.kind === 'local' ? assets.value.folder : null;
  const backup = await readBackup(folder);

  await withDatabase(async ({ db }) => {
    const existing = await findExisting(db, files);
    if (existing.length > 0) {
      const summary = existing.map((line) => `  ${line}`).join('\n');
      if (!replace) {
        throw new ScriptError(
          `There is already something in ${databaseName()}:\n${summary}\nNothing was changed. To delete it and restore the backup, run this again with --replace.`,
        );
      }
      console.log(`This deletes everything in ${databaseName()}:\n${summary}`);
      console.log(`and puts back the backup of ${backup.manifest.createdAt}.`);
      const answer = await askLine('Type replace to go on: ');
      if (answer.trim() !== 'replace') throw new ScriptError('Nothing was changed.');
    }

    const result = await restoreBackup(db, backup, files);
    console.log(
      `Restored ${result.rows} rows${result.files === null ? '' : ` and ${result.files} private files`}.`,
    );
    if (result.keptFiles !== null)
      console.log(`The files that were there before are now in ${result.keptFiles}`);
    if (backup.manifest.files === null || files === null) {
      console.warn('Uploaded files were not restored, because this backup or this site keeps them in S3.');
    }
    console.log('Sign-in sessions are not restored, so sign in again.');
  });
});
