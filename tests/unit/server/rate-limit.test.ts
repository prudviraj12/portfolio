import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { rateLimitBucket } from '@/server/db/schema';
import { consume, forget } from '@/server/rate-limit';
import { createTestDatabase, type TestDatabase } from '../../helpers/db';

let database: TestDatabase;

beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(() => database.close());
beforeEach(async () => {
  vi.useRealTimers();
  database.connect();
  await database.empty();
});

const rule = { key: 'test:somebody', limit: 5, windowSeconds: 60 };

describe.each(['with a database', 'without a database'])('consume %s', (mode) => {
  beforeEach(async () => {
    await forget(rule.key);
    if (mode === 'without a database') database.disconnect();
  });

  it('allows exactly the limit when calls arrive together', async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => consume(rule)));
    expect(results.filter((result) => result.ok)).toHaveLength(5);
    expect(results.map((result) => result.remaining).sort((a, b) => b - a)).toEqual([
      4,
      3,
      2,
      1,
      ...Array(16).fill(0),
    ]);
  });

  it('keeps the end of the window and counts keys separately', async () => {
    const first = await consume(rule);
    const second = await consume(rule);
    expect(second.resetAt).toEqual(first.resetAt);
    expect(first.resetAt.getTime() - Date.now()).toBeGreaterThan(55_000);
    expect(await consume({ ...rule, key: 'test:somebody-else' })).toMatchObject({ ok: true, remaining: 4 });
  });

  it('starts again after the window', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    for (let call = 0; call < 6; call += 1) await consume(rule);
    expect(await consume(rule)).toMatchObject({ ok: false, remaining: 0 });
    vi.setSystemTime(Date.now() + 61_000);
    expect(await consume(rule)).toMatchObject({ ok: true, remaining: 4 });
  });

  it('can be cleared', async () => {
    for (let call = 0; call < 6; call += 1) await consume(rule);
    await forget(rule.key);
    expect(await consume(rule)).toMatchObject({ ok: true, remaining: 4 });
  });
});

describe('the database', () => {
  it('never stores more than one row per key and stops counting past the limit', async () => {
    for (let call = 0; call < 12; call += 1) await consume(rule);
    const rows = await database.db.select().from(rateLimitBucket);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.count).toBe(rule.limit + 1);
  });

  it('falls back to memory when a query fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(database.db, 'insert').mockImplementation(() => {
      throw new Error('params: secret@example.test');
    });
    const key = 'test:broken';
    const results = await Promise.all(Array.from({ length: 8 }, () => consume({ ...rule, key })));
    expect(results.filter((result) => result.ok)).toHaveLength(5);
    expect(warn.mock.calls.flat().join(' ')).not.toContain('example.test');
    vi.restoreAllMocks();
  });
});
