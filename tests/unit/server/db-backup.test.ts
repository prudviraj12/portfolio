import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { saveDraft } from '@/server/content/repository';
import { seedMissing } from '@/server/content/seed';
import {
  analyticsDaily,
  asset,
  contentEntry,
  externalStat,
  message,
  rateLimitBucket,
  session,
  user,
} from '@/server/db/schema';
import { seedContent } from '@/content/seed';
import { createBackup, findExisting, readBackup, restoreBackup } from '../../../scripts/lib/backup';
import { ScriptError } from '../../../scripts/lib/run';
import { configureAuth, signIn } from '../../helpers/auth';
import { createTestDatabase, type TestDatabase } from '../../helpers/db';

let database: TestDatabase;
let folder: string;
let assets: string;

beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(() => database.close());

const letter = {
  name: 'Zoë "Quote" O\'Neil',
  email: 'person@example.test',
  purpose: 'other',
  body: 'Two lines\nand a \\ backslash, 5 % and 日本語.',
  idempotencyKey: 'one',
  contentHash: 'hash',
};

const everything = async () => {
  const { db } = database;
  const tables = [user, contentEntry, asset, message, externalStat, analyticsDaily];
  const rows: unknown[] = [];
  for (const table of tables) rows.push(await db.select().from(table));
  return rows;
};

beforeEach(async () => {
  const { db } = database;
  folder = await mkdtemp(path.join(tmpdir(), 'portfolio-backup-'));
  assets = path.join(folder, 'data', 'assets');
  await mkdir(path.join(assets, 'deep'), { recursive: true });
  await writeFile(path.join(assets, 'deep', 'one.bin'), new Uint8Array([0, 1, 2, 255]));
  await database.empty();
  configureAuth();
  await signIn(db);
  await seedMissing(db);
  const [project] = seedContent.projects;
  await saveDraft('project', project?.slug ?? '', { ...project, headline: 'An unpublished change' }, 1);
  await db.insert(message).values(letter);
  await db.insert(analyticsDaily).values({ day: '2026-12-26', path: '/', event: 'view', count: 3 });
  await db.insert(externalStat).values({ source: 'github', data: { stars: 4, list: [1, null] } });
  await db.insert(asset).values({
    kind: 'certificate',
    filename: 'one.bin',
    mime: 'application/octet-stream',
    bytes: 4,
    sha256: 'a'.repeat(64),
    storageKey: 'deep/one.bin',
  });
});
afterEach(() => rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));

const backUp = () =>
  createBackup({
    storage: { db: database.db, driver: 'pglite' },
    assets,
    parent: path.join(folder, 'backups'),
  });

describe('a backup', () => {
  it('brings every row and file back exactly, but no sign-in session', async () => {
    const { db } = database;
    const before = await everything();
    expect(await db.$count(session)).toBe(1);
    const saved = await backUp();
    expect(saved).toMatchObject({ tables: 10, files: 1 });
    expect(await readdir(path.join(saved.folder, 'tables'))).toHaveLength(10);
    expect(JSON.parse(await readFile(path.join(saved.folder, 'tables', 'session.json'), 'utf8'))).toEqual([]);

    await db.update(message).set({ body: 'Changed afterwards' });
    await db.delete(contentEntry).where(eq(contentEntry.kind, 'event'));
    await rm(path.join(assets, 'deep'), { recursive: true });
    await writeFile(path.join(assets, 'newer.bin'), 'newer');

    const result = await restoreBackup(db, await readBackup(saved.folder), assets);
    expect(await everything()).toEqual(before);
    expect(await db.$count(session)).toBe(0);
    expect([...(await readFile(path.join(assets, 'deep', 'one.bin')))]).toEqual([0, 1, 2, 255]);
    expect(result.files).toBe(1);
    expect(await readdir(result.keptFiles ?? '')).toEqual(
      ['deep', 'newer.bin'].filter((name) => name !== 'deep'),
    );
  });

  it('is refused when a table, a file or the manifest was changed', async () => {
    const { folder: good } = await backUp();
    const damage = async (name: string, change: (text: string) => string) => {
      const file = path.join(good, name);
      const text = await readFile(file, 'utf8');
      await writeFile(file, change(text));
      await expect(readBackup(good)).rejects.toBeInstanceOf(ScriptError);
      await writeFile(file, text);
    };
    await damage('tables/message.json', (text) => text.replace('person@', 'other@'));
    await damage('files/deep/one.bin', (text) => `${text}!`);
    await damage('manifest.json', (text) => text.replace('"format": 1', '"format": 2'));
    await damage('manifest.json', (text) => text.replace('deep/one.bin', '../../../outside.bin'));
    await damage('manifest.json', (text) => text.replace(/"migration": \d+/, '"migration": 9999999999999'));
    await expect(readBackup(path.join(folder, 'nowhere'))).rejects.toThrow('There is no backup');
  });

  it('says what a restore would overwrite', async () => {
    expect(await findExisting(database.db, assets)).toEqual(
      expect.arrayContaining(['1 row in user', '1 row in message', '1 private file']),
    );
    await database.empty();
    /* Counters come and go by themselves, so they do not count as something to lose. */
    await database.db.insert(rateLimitBucket).values({ key: 'a', count: 1, resetAt: new Date() });
    expect(await findExisting(database.db, path.join(folder, 'nowhere'))).toEqual([]);
  });

  it('changes nothing when it cannot be restored completely', async () => {
    const { folder: good } = await backUp();
    const backup = await readBackup(good);
    const before = await everything();
    const broken = [{ ...letter, id: 'not-a-uuid' }];
    const rows = new Map(backup.rows).set('message', broken);
    await expect(restoreBackup(database.db, { ...backup, rows }, assets)).rejects.toThrow();
    expect(await everything()).toEqual(before);
    expect(await readdir(path.dirname(assets))).toEqual(['assets']);
    expect(await readdir(assets)).toEqual(['deep']);
  });
});
