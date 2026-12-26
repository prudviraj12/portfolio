import 'server-only';
import { eq, lte, sql } from 'drizzle-orm';
import { getDb } from './db';
import { describeDatabaseError } from './db/errors';
import { rateLimitBucket } from './db/schema';
import type { Database } from './db/types';

export interface RateLimitRule {
  /** From `clientKey()`, so that it never contains an address. */
  key: string;
  limit: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  ok: boolean;
  /** How many more calls are allowed before `resetAt`. */
  remaining: number;
  resetAt: Date;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const MAX_MEMORY_BUCKETS = 5_000;
const CLEAN_EVERY_MS = 10 * 60_000;

const memory = new Map<string, Bucket>();
let lastCleaned = 0;

function result(count: number, limit: number, resetAt: Date): RateLimitResult {
  return { ok: count <= limit, remaining: Math.max(0, limit - count), resetAt };
}

/** Counts in this process only. Used when there is no database, and bounded so that it cannot fill the memory. */
function consumeInMemory({ key, limit, windowSeconds }: RateLimitRule, now: number): RateLimitResult {
  const existing = memory.get(key);
  const isRunning = existing !== undefined && existing.resetAt > now;
  const bucket: Bucket = {
    count: isRunning ? Math.min(existing.count + 1, limit + 1) : 1,
    resetAt: isRunning ? existing.resetAt : now + windowSeconds * 1_000,
  };
  /* Deleting first moves the key to the end, so the oldest untouched keys are the ones that make room. */
  memory.delete(key);
  if (memory.size >= MAX_MEMORY_BUCKETS) {
    for (const [other, { resetAt }] of memory) if (resetAt <= now) memory.delete(other);
    for (const other of memory.keys()) {
      if (memory.size < MAX_MEMORY_BUCKETS) break;
      memory.delete(other);
    }
  }
  memory.set(key, bucket);
  return result(bucket.count, limit, new Date(bucket.resetAt));
}

/** One statement decides and counts, so parallel calls cannot slip past the limit together. */
async function consumeInDatabase(db: Database, rule: RateLimitRule, now: Date): Promise<RateLimitResult> {
  const { key, limit, windowSeconds } = rule;
  const isOver = sql`${rateLimitBucket.resetAt} <= ${now.toISOString()}::timestamptz`;
  const [bucket] = await db
    .insert(rateLimitBucket)
    .values({ key, count: 1, resetAt: new Date(now.getTime() + windowSeconds * 1_000) })
    .onConflictDoUpdate({
      target: rateLimitBucket.key,
      set: {
        /* Stops counting one past the limit: refused calls need no exact number, and it cannot overflow. */
        count: sql`case when ${isOver} then 1 else least(${rateLimitBucket.count} + 1, ${limit + 1}::int) end`,
        resetAt: sql`case when ${isOver} then excluded.reset_at else ${rateLimitBucket.resetAt} end`,
      },
    })
    .returning({ count: rateLimitBucket.count, resetAt: rateLimitBucket.resetAt });
  if (!bucket) throw new Error('The rate limit was not stored.');
  return result(bucket.count, limit, bucket.resetAt);
}

async function removeExpired(db: Database, now: Date): Promise<void> {
  if (now.getTime() - lastCleaned < CLEAN_EVERY_MS) return;
  lastCleaned = now.getTime();
  await db.delete(rateLimitBucket).where(lte(rateLimitBucket.resetAt, now));
}

/**
 * Counts one call against a limit and says whether it is allowed. Works without storage too, but then every
 * server process counts for itself and starts again after a restart.
 */
export async function consume(rule: RateLimitRule): Promise<RateLimitResult> {
  const now = new Date();
  const db = await getDb();
  if (db === null) return consumeInMemory(rule, now.getTime());
  try {
    const outcome = await consumeInDatabase(db, rule, now);
    await removeExpired(db, now);
    return outcome;
  } catch (error) {
    console.warn(`[rate limit] Counting in memory, the database failed: ${describeDatabaseError(error)}`);
    return consumeInMemory(rule, now.getTime());
  }
}

/** Clears a counter, for example after somebody proved who they are. */
export async function forget(key: string): Promise<void> {
  memory.delete(key);
  const db = await getDb();
  await db?.delete(rateLimitBucket).where(eq(rateLimitBucket.key, key));
}
