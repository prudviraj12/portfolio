import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedContent } from '@/content/seed';
import { seedMissing } from '@/server/content/seed';
import { getDb, storageStatus } from '@/server/db';
import { openPglite } from '@/server/db/drivers';
import { describeDatabaseError, errorCode } from '@/server/db/errors';
import { FolderInUseError, lockFileFor } from '@/server/db/folder-lock';
import { storageHolder } from '@/server/db/holder';
import { asset, contentEntry, message } from '@/server/db/schema';
import { closeStorage } from '@/server/db/storage';
import { createTestDatabase, type TestDatabase } from '../../helpers/db';

describe('the schema', () => {
  let database: TestDatabase;

  beforeAll(async () => {
    database = await createTestDatabase();
  });
  afterAll(() => database.close());

  const codeOf = async (query: PromiseLike<unknown>): Promise<string | null> => {
    try {
      await query;
      return null;
    } catch (error) {
      return errorCode(error);
    }
  };
  const REFUSED_BY_CHECK = '23514';

  it('has exactly the tables the architecture names', async () => {
    const { rows } = (await database.db.execute(
      sql`select table_name from information_schema.tables where table_schema = 'public' order by 1`,
    )) as unknown as { rows: { table_name: string }[] };
    expect(rows.map((row) => row.table_name)).toEqual([
      'account',
      'analytics_daily',
      'asset',
      'content_entry',
      'external_stat',
      'message',
      'rate_limit_bucket',
      'session',
      'user',
      'verification',
    ]);
  });

  it('refuses unknown kinds, origins and entries without any text', async () => {
    const { db } = database;
    const entry = { slug: 'x', published: { a: 1 } };
    const insert = (values: object) =>
      db.insert(contentEntry).values(values as typeof contentEntry.$inferInsert);
    expect(await codeOf(insert({ ...entry, kind: 'poem' }))).toBe(REFUSED_BY_CHECK);
    expect(await codeOf(insert({ ...entry, kind: 'project', origin: 'stranger' }))).toBe(REFUSED_BY_CHECK);
    expect(await codeOf(insert({ kind: 'project', slug: 'x' }))).toBe(REFUSED_BY_CHECK);
  });

  it('refuses unknown message states and impossible files', async () => {
    const { db } = database;
    const letter = {
      name: 'Invented Person',
      email: 'person@example.test',
      purpose: 'other',
      body: 'Hello',
      idempotencyKey: 'one',
      contentHash: 'hash',
    };
    const lost = { ...letter, delivery: 'lost' } as unknown as typeof message.$inferInsert;
    expect(await codeOf(db.insert(message).values(lost))).toBe(REFUSED_BY_CHECK);
    const file = {
      kind: 'image',
      filename: 'a.png',
      mime: 'image/png',
      bytes: 10,
      sha256: 'short',
      storageKey: 'a',
    };
    expect(await codeOf(db.insert(asset).values(file))).toBe(REFUSED_BY_CHECK);
  });

  it('describes a failed query without its parameters', async () => {
    const query = database.db.insert(message).values({
      name: 'Invented Person',
      email: 'person@example.test',
      purpose: 'other',
      body: 'Private words',
      status: 'lost' as 'read',
      idempotencyKey: 'two',
      contentHash: 'hash',
    });
    const error = await query.then(
      () => null,
      (reason: unknown) => reason,
    );
    expect(String(error)).toContain('person@example.test');
    expect(describeDatabaseError(error)).toBe('Error (23514)');
  });
});

describe('opening storage', () => {
  let folder: string;

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'portfolio-db-'));
    vi.stubEnv('DATA_DIR', folder);
    storageHolder().slot = { state: 'idle' };
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(async () => {
    await closeStorage();
    vi.restoreAllMocks();
    await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });

  it('opens once for parallel callers, fills an empty database and closes', async () => {
    const [first, second] = await Promise.all([getDb(), getDb()]);
    expect(first).not.toBeNull();
    expect(second).toBe(first);
    expect(await storageStatus()).toEqual({ available: true, driver: 'pglite', reason: null });
    expect(await first?.$count(contentEntry)).toBeGreaterThan(5);

    await closeStorage();
    expect(await getDb()).toBeNull();
    expect(await readdir(folder)).toEqual(['postgres']);
  });

  it('brings a folder up to date that an older version of the site filled', async () => {
    const older = await openPglite(path.join(folder, 'postgres'));
    await seedMissing(older.db);
    const { copy } = seedContent;
    const introduction = 'Words of the owner';
    await older.db
      .update(contentEntry)
      .set({ published: { ...copy, projects: { title: 'Six projects', introduction } }, origin: 'owner' })
      .where(eq(contentEntry.kind, 'copy'));
    await older.close();

    const db = await getDb();
    const stored = await db!
      .select({ published: contentEntry.published })
      .from(contentEntry)
      .where(and(eq(contentEntry.kind, 'copy'), eq(contentEntry.slug, 'main')));
    expect(stored).toEqual([
      { published: { ...copy, projects: { title: copy.projects.title, introduction } } },
    ]);
  });

  it('never opens anything while the site is built', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    expect(await getDb()).toBeNull();
    expect(await storageStatus()).toMatchObject({ available: false });
    expect(storageHolder().slot).toEqual({ state: 'idle' });
    expect(await readdir(folder)).toEqual([]);
  });

  it('refuses a folder that is already open, then keeps its data after a restart', async () => {
    const data = path.join(folder, 'postgres');
    const first = await openPglite(data);
    await first.db
      .insert(contentEntry)
      .values({ kind: 'project', slug: 'kept', published: { any: 'thing' } });

    await expect(openPglite(data)).rejects.toBeInstanceOf(FolderInUseError);
    expect(await getDb()).toBeNull();
    expect(await storageStatus()).toEqual({
      available: false,
      driver: 'pglite',
      reason: 'Another process is using the local database folder.',
    });

    await first.close();
    const second = await openPglite(data);
    expect((await second.db.select().from(contentEntry)).map((row) => row.slug)).toEqual(['kept']);
    await second.close();
  });

  it('takes over a lock left behind by a process that no longer runs', async () => {
    const data = path.join(folder, 'postgres');
    const { hostname } = await import('node:os');
    await writeFile(lockFileFor(data), JSON.stringify({ id: 'old', pid: 2 ** 30, host: hostname() }));
    const storage = await openPglite(data);
    const holder = JSON.parse(await readFile(lockFileFor(data), 'utf8')) as { pid: number };
    expect(holder.pid).toBe(process.pid);
    await storage.close();
  });

  it('leaves the lock alone when somebody else has taken it over', async () => {
    const data = path.join(folder, 'postgres');
    const known = process.listeners('exit');
    const storage = await openPglite(data);
    const onExit = process.listeners('exit').filter((listener) => !known.includes(listener));
    expect(onExit.length).toBeGreaterThan(0);

    const theirs = JSON.stringify({ id: 'theirs', pid: 1, host: 'another-computer' });
    await writeFile(lockFileFor(data), theirs);
    for (const listener of onExit) listener(0);
    await storage.close();
    expect(await readFile(lockFileFor(data), 'utf8')).toBe(theirs);
  });

  it.each([
    { name: 'leaves the exit to a server that listens too', somebodyElse: true, exits: [] },
    { name: 'ends a script that nobody else would end', somebodyElse: false, exits: [[143]] },
  ])('closes when the process is asked to stop and $name', async ({ somebodyElse, exits }) => {
    /* Storage opened by earlier tests still listens. */
    process.removeAllListeners('SIGTERM');
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    expect(await getDb()).not.toBeNull();
    expect(await readdir(folder)).toEqual(['postgres', 'postgres.lock']);
    if (somebodyElse) process.once('SIGTERM', () => undefined);

    process.emit('SIGTERM');
    await vi.waitFor(async () => expect(await readdir(folder)).toEqual(['postgres']), { timeout: 10_000 });
    expect(exit.mock.calls).toEqual(exits);
    expect(await getDb()).toBeNull();
  });

  it('tries again in the background after a failure, without making anybody wait', async () => {
    const data = path.join(folder, 'postgres');
    const other = await openPglite(data);
    expect(await getDb()).toBeNull();
    await other.close();
    expect(await getDb()).toBeNull();

    const { slot } = storageHolder();
    if (slot.state !== 'failed') throw new Error(`Expected a failure, found ${slot.state}.`);
    slot.retryAt = Date.now();
    expect(await getDb()).toBeNull();
    expect((await storageStatus()).reason).toBe('Another process is using the local database folder.');
    await vi.waitFor(async () => expect(await getDb()).not.toBeNull(), { timeout: 15_000, interval: 50 });
    expect(await storageStatus()).toMatchObject({ available: true, reason: null });
  });

  it('explains an unusable folder without naming it', async () => {
    const file = path.join(folder, 'a-file');
    await writeFile(file, 'not a folder');
    vi.stubEnv('DATA_DIR', file);
    expect(await getDb()).toBeNull();
    const { available, reason } = await storageStatus();
    expect(available).toBe(false);
    expect(reason).toBe('The folder in DATA_DIR cannot be written.');
  });

  it('reports an unreachable PostgreSQL without its address or sign-in details', async () => {
    const password = 'only-for-this-test';
    vi.stubEnv('DATABASE_URL', `postgres://somebody:${password}@127.0.0.1:1/portfolio`);
    expect(await getDb()).toBeNull();
    expect(await storageStatus()).toEqual({
      available: false,
      driver: 'postgresql',
      reason: 'PostgreSQL did not answer at the address in DATABASE_URL.',
    });
    const logged = vi.mocked(console.warn).mock.calls.flat().join(' ');
    expect(logged).toContain('ECONNREFUSED');
    expect(logged).not.toMatch(/somebody|127\.0\.0\.1/);
    expect(logged).not.toContain(password);
  });
});
