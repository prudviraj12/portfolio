import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { cp, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { getTableName, is, sql, type SQL } from 'drizzle-orm';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { errorCode } from '@/server/db/errors';
import { migrationsFolder } from '@/server/db/migrations';
import * as schema from '@/server/db/schema';
import type { Database, OpenStorage } from '@/server/db/types';
import { ScriptError } from './run';

/**
 * A backup is a folder: `manifest.json`, one JSON file per table and a copy of the private files. PostgreSQL turns
 * rows into JSON and back by itself, so dates and numbers survive without this code knowing their types.
 */

/**
 * Rows that are neither saved nor restored: a backup should not hold keys to the dashboard, and a restored session
 * would sign somebody in who has signed out since.
 */
const SHORT_LIVED = new Set(['rate_limit_bucket', 'session', 'verification']);
const ROWS_PER_INSERT = 500;

type Row = Record<string, unknown>;

const checksum = z.string().regex(/^[0-9a-f]{64}$/);
const manifestSchema = z.object({
  format: z.literal(1),
  createdAt: z.iso.datetime(),
  /** The newest migration of the site that made the backup. */
  migration: z.number().int(),
  tables: z.record(z.string(), z.object({ rows: z.number().int().min(0), sha256: checksum })),
  /** Null when uploads are kept in S3, which this tool does not copy. */
  files: z.array(z.object({ path: z.string(), bytes: z.number().int(), sha256: checksum })).nullable(),
});
type Manifest = z.infer<typeof manifestSchema>;

/** Every table of the schema, so that a new one cannot be forgotten. Parents come before their children. */
const TABLES: PgTable[] = [];
function add(table: PgTable): void {
  if (TABLES.includes(table)) return;
  for (const key of getTableConfig(table).foreignKeys) add(key.reference().foreignTable);
  TABLES.push(table);
}
for (const value of Object.values(schema)) if (is(value, PgTable)) add(value);

const newestMigration = (): number =>
  Math.max(
    ...readMigrationFiles({ migrationsFolder: migrationsFolder() }).map(({ folderMillis }) => folderMillis),
  );

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');

async function sha256OfFile(file: string): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(createReadStream(file), hash);
  return hash.digest('hex');
}

/** Paths of all files below a folder, with forward slashes. A folder that does not exist has none. */
async function listFiles(folder: string): Promise<string[]> {
  try {
    const entries = await readdir(folder, { recursive: true, withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) =>
        path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'),
      )
      .sort();
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return [];
    throw error;
  }
}

interface BackupOptions {
  storage: Pick<OpenStorage, 'db' | 'driver'>;
  /** The folder with private uploads, or null when they are in S3. */
  assets: string | null;
  /** Where the backup folder is created. */
  parent: string;
}

export interface BackupResult {
  folder: string;
  rows: number;
  tables: number;
  files: number | null;
}

/** Writes a complete backup. An interrupted one keeps the ending `.partial` and cannot be mistaken for a good one. */
export async function createBackup({ storage, assets, parent }: BackupOptions): Promise<BackupResult> {
  const createdAt = new Date().toISOString();
  const folder = path.join(parent, createdAt.slice(0, 19).replaceAll(':', '-'));
  const partial = `${folder}.partial`;
  await mkdir(path.join(partial, 'tables'), { recursive: true, mode: 0o700 });

  /* One snapshot for all tables, because a site on PostgreSQL may go on writing meanwhile. */
  const contents = await storage.db.transaction(
    async (tx) => {
      const found: [string, Row[]][] = [];
      for (const table of TABLES) {
        const name = getTableName(table);
        const rows = SHORT_LIVED.has(name)
          ? []
          : await tx.select({ row: sql<Row>`to_jsonb(${table})` }).from(table);
        found.push([name, rows.map(({ row }) => row)]);
      }
      return found;
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );

  const tables: Manifest['tables'] = {};
  for (const [name, rows] of contents) {
    const text = `${JSON.stringify(rows, null, 1)}\n`;
    await writeFile(path.join(partial, 'tables', `${name}.json`), text, { mode: 0o600 });
    tables[name] = { rows: rows.length, sha256: sha256(text) };
  }

  let files: Manifest['files'] = null;
  if (assets !== null) {
    files = [];
    for (const name of await listFiles(assets)) {
      const copy = path.join(partial, 'files', name);
      await cp(path.join(assets, name), copy);
      files.push({ path: name, bytes: (await stat(copy)).size, sha256: await sha256OfFile(copy) });
    }
  }

  const manifest: Manifest = { format: 1, createdAt, migration: newestMigration(), tables, files };
  await writeFile(path.join(partial, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  await rename(partial, folder);
  return {
    folder,
    rows: contents.reduce((sum, [, rows]) => sum + rows.length, 0),
    tables: contents.length,
    files: files === null ? null : files.length,
  };
}

export interface Backup {
  folder: string;
  manifest: Manifest;
  rows: ReadonlyMap<string, Row[]>;
}

async function readManifest(folder: string): Promise<Manifest> {
  let text: string;
  try {
    text = await readFile(path.join(folder, 'manifest.json'), 'utf8');
  } catch {
    throw new ScriptError(`There is no backup in ${folder}. Choose a folder that contains manifest.json.`);
  }
  try {
    return manifestSchema.parse(JSON.parse(text));
  } catch {
    throw new ScriptError('The manifest.json of this backup is damaged or was made by something else.');
  }
}

/** Reads a backup and compares every file with its checksum, so that a damaged one is refused before anything changes. */
export async function readBackup(folder: string): Promise<Backup> {
  const manifest = await readManifest(folder);
  if (manifest.migration > newestMigration()) {
    throw new ScriptError('This backup was made by a newer version of the site. Update the site first.');
  }
  const damaged = (name: string) =>
    new ScriptError(`${name} in this backup is damaged. Nothing was changed.`);

  const rows = new Map<string, Row[]>();
  for (const [name, expected] of Object.entries(manifest.tables)) {
    const text = await readFile(path.join(folder, 'tables', `${path.basename(name)}.json`), 'utf8').catch(
      () => '',
    );
    if (sha256(text) !== expected.sha256) throw damaged(`The table ${name}`);
    rows.set(name, z.array(z.record(z.string(), z.unknown())).parse(JSON.parse(text)));
  }
  const root = path.join(folder, 'files');
  for (const file of manifest.files ?? []) {
    const source = path.resolve(root, file.path);
    if (!source.startsWith(root + path.sep)) throw damaged('The list of files');
    if ((await sha256OfFile(source).catch(() => '')) !== file.sha256) throw damaged(`The file ${file.path}`);
  }
  return { folder, manifest, rows };
}

/** What a restore would overwrite, as phrases like `22 rows in content_entry`. */
export async function findExisting(db: Database, assets: string | null): Promise<string[]> {
  const found: string[] = [];
  for (const table of TABLES) {
    const name = getTableName(table);
    const count = SHORT_LIVED.has(name) ? 0 : await db.$count(table);
    if (count > 0) found.push(`${count} ${count === 1 ? 'row' : 'rows'} in ${name}`);
  }
  const files = assets === null ? 0 : (await listFiles(assets)).length;
  if (files > 0) found.push(`${files} private ${files === 1 ? 'file' : 'files'}`);
  return found;
}

const list = (parts: SQL[]): SQL => sql.join(parts, sql`, `);

async function insertRows(db: Database, table: PgTable, rows: readonly Row[]): Promise<void> {
  const [first] = rows;
  if (first === undefined) return;
  /* Columns that are newer than the backup are not mentioned, so they get their default value. */
  const known = getTableConfig(table).columns.filter((column) => column.name in first);
  const columns = list(known.map((column) => sql`${sql.identifier(column.name)}`));
  for (let start = 0; start < rows.length; start += ROWS_PER_INSERT) {
    const part = JSON.stringify(rows.slice(start, start + ROWS_PER_INSERT));
    await db.execute(
      sql`insert into ${table} (${columns}) select ${columns} from jsonb_populate_recordset(null::${table}, ${part}::jsonb)`,
    );
  }
}

interface Swap {
  /** Where the files that were there before are now, or null when there were none. */
  kept: string | null;
  undo(): Promise<void>;
}

/** Puts a new folder in the place of the current one. The current one stays next to it under another name. */
async function swapFolder(current: string, incoming: string): Promise<Swap> {
  const stamp = new Date().toISOString().slice(0, 19).replaceAll(':', '-');
  const kept = (await listFiles(current)).length > 0 ? `${current}.before-${stamp}` : null;
  if (kept === null) await rm(current, { recursive: true, force: true });
  else await rename(current, kept);
  const putBack = async () => {
    if (kept !== null) await rename(kept, current);
  };
  try {
    await rename(incoming, current);
  } catch (error) {
    await putBack();
    throw error;
  }
  return {
    kept,
    async undo() {
      await rename(current, incoming);
      await putBack();
    },
  };
}

async function copyFiles(backup: Backup, incoming: string): Promise<void> {
  await rm(incoming, { recursive: true, force: true });
  await mkdir(incoming, { recursive: true, mode: 0o700 });
  for (const file of backup.manifest.files ?? []) {
    await cp(path.join(backup.folder, 'files', file.path), path.join(incoming, file.path));
  }
}

export interface RestoreResult {
  rows: number;
  /** Null when files were left alone, because either side keeps them in S3. */
  files: number | null;
  keptFiles: string | null;
}

/**
 * Replaces everything with the content of a backup. Either all of it arrives or nothing changes: the tables are
 * written in one transaction, and the files move into place just before that transaction is confirmed.
 */
export async function restoreBackup(
  db: Database,
  backup: Backup,
  assets: string | null,
): Promise<RestoreResult> {
  const files = backup.manifest.files;
  const target =
    assets === null || files === null ? null : { current: assets, incoming: `${assets}.restoring` };
  const undo: Swap['undo'][] = [];
  try {
    if (target !== null) await copyFiles(backup, target.incoming);
    return await db.transaction(async (tx) => {
      let restored = 0;
      await tx.execute(sql`truncate ${list(TABLES.map((table) => sql`${table}`))}`);
      for (const table of TABLES) {
        const name = getTableName(table);
        const rows = SHORT_LIVED.has(name) ? [] : (backup.rows.get(name) ?? []);
        await insertRows(tx, table, rows);
        restored += rows.length;
      }
      if (target === null) return { rows: restored, files: null, keptFiles: null };
      const swap = await swapFolder(target.current, target.incoming);
      undo.push(swap.undo);
      return { rows: restored, files: files?.length ?? 0, keptFiles: swap.kept };
    });
  } catch (error) {
    for (const step of undo) await step();
    throw error;
  } finally {
    if (target !== null) await rm(target.incoming, { recursive: true, force: true });
  }
}
