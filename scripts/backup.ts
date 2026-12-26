import path from 'node:path';
import { parseArgs } from 'node:util';
import { env } from '@/server/env';
import { createBackup } from './lib/backup';
import { databaseName, withDatabase } from './lib/database';
import { run, ScriptError } from './lib/run';

function readParent(): string {
  try {
    const { values } = parseArgs({ options: { to: { type: 'string', default: 'backups' } } });
    return path.resolve(values.to);
  } catch {
    throw new ScriptError('Usage: npm run backup, or npm run backup -- --to <folder>');
  }
}

/** Saves every table and the private files into a new folder below ./backups. */
void run(async () => {
  const parent = readParent();
  const assets = env.assetStorage;
  if (!assets.ready)
    throw new ScriptError(`The file storage is not configured: ${assets.missing.join(', ')}.`);
  const folder = assets.value.kind === 'local' ? assets.value.folder : null;

  const result = await withDatabase((storage) => createBackup({ storage, assets: folder, parent }));
  console.log(`Saved ${result.rows} rows from ${result.tables} tables in ${databaseName()}.`);
  if (result.files === null) {
    console.warn('Uploaded files are in S3 and are not part of this backup. Back up the bucket separately.');
  } else {
    console.log(`Saved ${result.files} private files.`);
  }
  console.log(`The backup is in ${result.folder}`);
  console.log(
    'It contains contact messages, certificates and the password hash of the owner. Keep it private.',
  );
});
