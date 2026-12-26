import 'server-only';
import { and, eq } from 'drizzle-orm';
import { unstable_cache } from 'next/cache';
import { after } from 'next/server';
import { z } from 'zod';
import { snapshotOfGithub, snapshotOfLeetcode } from '@/content/stats';
import {
  github,
  leetcode,
  type Github,
  type Snapshot,
  type Stats,
  type statsImport,
  type statsRemoval,
} from '@/lib/stats';
import { getDb, schema, type Database } from './db';
import { describeDatabaseError } from './db/errors';
import { env } from './env';

/**
 * Public statistics. Nothing here needs a database: GitHub's numbers come from its official API and are kept in the
 * cache that all instances of the site share. A database, when there is one, adds the last good answer and whatever
 * the owner entered. The snapshot in `src/content/stats` is the last resort. `readStats()` never throws.
 */
const table = schema.externalStat;
type Row = typeof table.$inferSelect;
type Reading = { data: Github; updated: string };
type Failure = 'limited' | 'offline' | 'partial';

const MINUTE = 60_000;
const DAY = 86_400_000;
/** How long an answer from GitHub is good enough. After that a new one is fetched behind the visitor's back. */
const REFRESH = 180 * MINUTE;
/** How long GitHub is left alone after it did not answer as hoped. */
const RETRY: Record<Failure, number> = { limited: 30 * MINUTE, offline: 10 * MINUTE, partial: 10 * MINUTE };
/** All requests of one reading together. */
const TIMEOUT = 8_000;
/** How long a page waits for a shared copy. A hit takes a few milliseconds, a visitor never waits for GitHub. */
const PATIENCE = 250;

class ReadingFailed extends Error {
  override name = 'ReadingFailed';
  constructor(
    readonly reason: Failure,
    /** Everything but the calendar arrived. Good enough to show once, too little to keep for hours. */
    readonly reading: Reading | null = null,
  ) {
    super(`GitHub: ${reason}`);
  }
}

/* ---------------------------------------------------------------------------------------------- GitHub's API */

type Query = (path: string, body?: object) => Promise<unknown>;

const isoDay = (time: number): string => new Date(time).toISOString().slice(0, 10);
const ofUser = z.object({ public_repos: z.int().nonnegative(), followers: z.int().nonnegative() });
const ofRepositories = z.array(
  z.object({
    private: z.literal(false),
    language: z.string().max(50).nullable(),
    stargazers_count: z.int().nonnegative(),
  }),
);
const ofCommits = z.object({
  total_count: z.int().nonnegative(),
  incomplete_results: z.boolean().optional(),
  items: z.array(
    z.object({ commit: z.object({ author: z.object({ date: z.string().regex(/^\d{4}-\d\d-\d\dT/) }) }) }),
  ),
});
const ofContributions = z.object({
  data: z.object({
    user: z.object({
      contributionsCollection: z.object({
        totalCommitContributions: z.int().nonnegative(),
        contributionCalendar: z.object({
          weeks: z.array(
            z.object({
              contributionDays: z.array(
                z.object({ date: z.iso.date(), contributionCount: z.int().nonnegative() }),
              ),
            }),
          ),
        }),
      }),
    }),
  }),
});

/**
 * Public commits per day from GitHub's official commit search, which works without a token. Only the dates are read:
 * names, addresses and messages in the answer are dropped by the schema.
 */
async function publicCommits(login: string, query: Query): Promise<Partial<Github>> {
  const today = Date.parse(isoDay(Date.now()));
  let first = today - 364 * DAY;
  const perDay = new Map<string, number>();
  /* The search gives out 1000 results at most, newest first. */
  for (let page = 1; page <= 10; page++) {
    const { total_count, incomplete_results, items } = ofCommits.parse(
      await query(
        `search/commits?q=author:${login}+author-date:%3E%3D${isoDay(first)}&sort=author-date&order=desc&per_page=100&page=${page}`,
      ),
    );
    if (incomplete_results) throw new Error('GitHub did not finish the search.');
    for (const { commit } of items) {
      const day = commit.author.date.slice(0, 10);
      perDay.set(day, (perDay.get(day) ?? 0) + 1);
    }
    if (items.length < 100) break;
    /* More than can be read: the calendar starts after the last day that may be incomplete. */
    if (page === 10 && total_count > 1000)
      first = Date.parse(items.at(-1)!.commit.author.date.slice(0, 10)) + DAY;
  }
  const calendar = [];
  for (let day = first; day <= today; day += DAY)
    calendar.push({ date: isoDay(day), count: perDay.get(isoDay(day)) ?? 0 });
  return { calendar, commits: calendar.reduce((sum, day) => sum + day.count, 0), counts: 'commits' };
}

/** The calendar of the profile page. GitHub gives it only to programs with a token, and only through GraphQL. */
async function allContributions(login: string, query: Query): Promise<Partial<Github>> {
  const answer = await query('graphql', {
    query:
      'query($login:String!){user(login:$login){contributionsCollection{totalCommitContributions contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}',
    variables: { login },
  });
  const { totalCommitContributions, contributionCalendar } =
    ofContributions.parse(answer).data.user.contributionsCollection;
  const calendar = contributionCalendar.weeks
    .flatMap((week) => week.contributionDays)
    .map((day) => ({ date: day.date, count: day.contributionCount }))
    .slice(-366);
  return { calendar, commits: totalCommitContributions, counts: 'contributions' };
}

async function readWith(token: string | null): Promise<Reading> {
  const signal = AbortSignal.timeout(TIMEOUT);
  const query: Query = async (path, body) => {
    const answer = await fetch('https://api.github.com/' + path, {
      /* No API version on purpose: a version that has been retired is refused, no version is always answered. */
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'developer-portfolio',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal,
      cache: 'no-store',
      redirect: 'error',
      ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    });
    if (answer.ok) return answer.json();
    if (answer.status === 401 && token) throw new TokenRefused();
    throw new ReadingFailed([403, 429].includes(answer.status) ? 'limited' : 'offline');
  };

  const login = encodeURIComponent(env.githubLogin);
  const user = ofUser.parse(await query(`users/${login}`));
  const languages = new Map<string, number>();
  let stars = 0;
  for (let page = 1; page <= Math.min(10, Math.ceil(user.public_repos / 100)); page++) {
    const repositories = await query(`users/${login}/repos?type=owner&per_page=100&page=${page}`);
    for (const { language, stargazers_count } of ofRepositories.parse(repositories)) {
      stars += stargazers_count;
      if (language) languages.set(language, (languages.get(language) ?? 0) + 1);
    }
  }
  const numbers = {
    repositories: user.public_repos,
    followers: user.followers,
    stars,
    languages: Object.fromEntries(languages),
  };
  const updated = new Date().toISOString();
  const days =
    (token && (await allContributions(env.githubLogin, query).catch(() => null))) ||
    (await publicCommits(login, query).catch(() => null));
  const whole = github.safeParse({ ...numbers, ...days });
  if (days && whole.success) return { data: whole.data, updated };
  /* Losing the calendar is no reason to lose the other numbers. */
  throw new ReadingFailed('partial', { data: github.parse({ ...numbers, calendar: [] }), updated });
}

class TokenRefused extends Error {}

/** One reading of everything the page shows. For the site and for `npm run stats:snapshot`. */
export async function readGithub(): Promise<Reading> {
  try {
    return await readWith(env.githubToken);
  } catch (error) {
    if (!(error instanceof TokenRefused)) throw error;
    console.warn('[stats] GitHub refused GITHUB_TOKEN. It may have expired. Reading without it.');
    return readWith(null);
  }
}

/**
 * The same reading for all instances, kept by Next.js outside of the running process. When it is too old, the old one
 * is handed out once more while a new one is fetched. A failed reading is never kept. Tools and tests run without
 * Next.js, so they always read.
 */
const sharedReading = (): Promise<Reading> =>
  process.env.NEXT_RUNTIME
    ? unstable_cache(() => politely(readGithub), ['github-statistics', env.githubLogin], {
        revalidate: REFRESH / 1000,
      })()
    : readGithub();

/** What went wrong last in this process. With a database the table remembers it for all of them. */
let trouble: { error: ReadingFailed; at: number } | null = null;

const isResting = (): boolean => trouble !== null && Date.now() - trouble.at < RETRY[trouble.error.reason];

/** Does not ask again while GitHub is being left alone. */
async function politely(read: () => Promise<Reading>): Promise<Reading> {
  if (isResting()) throw trouble!.error;
  try {
    const reading = await read();
    trouble = null;
    return reading;
  } catch (error) {
    trouble = {
      error: error instanceof ReadingFailed ? error : new ReadingFailed('offline'),
      at: Date.now(),
    };
    throw trouble.error;
  }
}

/* ------------------------------------------------------------------------------------------------- Database */

export async function saveStats(
  { source, data, updated }: z.infer<typeof statsImport>,
  origin: 'api' | 'import' = 'import',
) {
  const db = await getDb();
  if (!db) throw Error('Storage unavailable');
  await store(db, { source, data, origin, fetchedAt: updated ? new Date(updated) : new Date() });
}

async function store(
  db: Database,
  copy: { source: string; data: unknown; origin: 'api' | 'import'; fetchedAt: Date },
): Promise<void> {
  const record = { ...copy, checkedAt: new Date(), status: 'ok', message: null };
  await db
    .insert(table)
    .values(record)
    .onConflictDoUpdate({
      target: table.source,
      set: record,
      /* What the owner entered is never replaced by itself. */
      setWhere: copy.origin === 'api' ? eq(table.origin, 'api') : undefined,
    });
}

/** Takes back what the owner entered. GitHub's own numbers return with the next visitor. */
export async function removeImport({ source }: z.infer<typeof statsRemoval>): Promise<void> {
  const db = await getDb();
  if (!db) throw Error('Storage unavailable');
  await db.delete(table).where(and(eq(table.source, source), eq(table.origin, 'import')));
}

/** A database that fails counts as none at all. */
async function savedRows(db: Database | null): Promise<Row[]> {
  if (!db) return [];
  try {
    return await db.select().from(table);
  } catch (error) {
    console.warn(`[stats] The saved numbers could not be read: ${describeDatabaseError(error)}`);
    return [];
  }
}

async function remember(db: Database | null, work: (db: Database) => Promise<unknown>): Promise<void> {
  if (!db) return;
  try {
    await work(db);
  } catch (error) {
    console.warn(`[stats] The numbers could not be saved: ${describeDatabaseError(error)}`);
  }
}

function copyFrom<T>(row: Row | undefined, validator: z.ZodType<T>): Snapshot<T> {
  const parsed = validator.safeParse(row?.data);
  if (!row?.fetchedAt || !parsed.success) return null;
  return {
    data: parsed.data,
    updated: row.fetchedAt.toISOString(),
    origin: row.origin,
    /* A row without a calendar is new all the same. */
    stale: row.status === 'limited' || row.status === 'offline',
  };
}

/* ------------------------------------------------------------------------------------------------ Best copy */

const newest = <T extends { updated: string }>(copies: (T | null | undefined)[]): T | null =>
  copies.reduce<T | null>(
    (best, copy) => (copy && (!best || copy.updated > best.updated) ? copy : best),
    null,
  );

/** Adds the last calendar that is known when GitHub sent everything but the calendar. */
function withCalendar(data: Github, copies: Snapshot<Github>[]): Github {
  if (data.calendar.length) return data;
  const earlier = newest(
    copies.flatMap((copy) => {
      const { calendar, counts, commits, earlier: before } = copy?.data ?? {};
      return [
        before,
        /* Without the word for what was counted it cannot be shown. */
        copy && calendar?.length && counts ? { calendar, counts, commits, updated: copy.updated } : null,
      ];
    }),
  );
  return earlier ? { ...data, earlier } : data;
}

let current: Promise<Snapshot<Github>> | undefined;

/** Asks for GitHub's numbers and keeps them. Null when there are none to be had. */
async function refresh(
  db: Database | null,
  saved: Snapshot<Github>,
  copies: Snapshot<Github>[],
): Promise<Snapshot<Github>> {
  const keep = async (reading: Reading, status: 'ok' | Failure): Promise<Snapshot<Github>> => {
    const data = withCalendar(reading.data, copies);
    await remember(db, async (open) => {
      if (!saved || reading.updated > saved.updated)
        await store(open, { source: 'github', data, origin: 'api', fetchedAt: new Date(reading.updated) });
      await note(open, status);
    });
    return { data, updated: reading.updated, origin: 'api', stale: false };
  };
  try {
    return await keep(await sharedReading(), 'ok');
  } catch (error) {
    const { reason, reading } = error instanceof ReadingFailed ? error : new ReadingFailed('offline');
    if (reading) return keep(reading, reason);
    await remember(db, (open) => note(open, reason));
    return null;
  }
}

/** Writes down when GitHub was asked and what came of it, next to the last good copy. */
async function note(db: Database, status: 'ok' | Failure): Promise<void> {
  const record = { source: 'github', checkedAt: new Date(), status };
  await db
    .insert(table)
    .values(record)
    .onConflictDoUpdate({ target: table.source, set: record, setWhere: eq(table.origin, 'api') });
}

const isDue = (row: Row | undefined): boolean => {
  if (!row?.checkedAt) return true;
  const rest = row.status && row.status in RETRY ? RETRY[row.status as Failure] : REFRESH;
  return Date.now() - row.checkedAt.getTime() > rest;
};

/** The answer is sent without it, but the instance must stay awake until it is done. */
function finishLater(work: Promise<unknown>): void {
  try {
    after(() => work);
  } catch {
    /* Outside of a request nobody puts the process to sleep. */
  }
}

/** GitHub's own answer, unless it is so old that something else may be newer in a way that matters. */
const ifRecent = (copy: Snapshot<Github> | undefined): Snapshot<Github> =>
  copy && !copy.stale && Date.now() - Date.parse(copy.updated) < 2 * REFRESH ? copy : null;

async function githubNumbers(
  db: Database | null,
  row: Row | undefined,
  wait: boolean,
): Promise<Snapshot<Github>> {
  const saved = copyFrom(row, github);
  if (saved?.origin === 'import') return saved;
  const copies = [saved, snapshotOfGithub(env.githubLogin)];
  const best = newest(copies);
  /* `next build` renders pages too, and a build must not depend on somebody else's server. */
  if (env.isBuilding) return best;
  if (!isDue(row)) return ifRecent(saved) ?? best;

  const asking = (current ??= refresh(db, saved, copies).finally(() => {
    current = undefined;
  }));
  const found = wait
    ? await asking
    : await Promise.race([asking, new Promise<undefined>((resolve) => setTimeout(resolve, PATIENCE))]);
  if (found === undefined) finishLater(asking);
  if (found === null) return best && { ...best, stale: true };
  /* The shared reading of a quiet site can be older than the snapshot of a new version. */
  return ifRecent(found) ?? newest([found, best]);
}

/**
 * What the Coding page shows. Pages call it as it is and get the best copy there is right now. `wait` is for the
 * request that follows once the page is on screen: it may take as long as GitHub needs.
 */
export async function readStats(wait = false): Promise<Stats> {
  const at = new Date().toISOString();
  const db = env.isBuilding ? null : await getDb().catch(() => null);
  const rows = await savedRows(db);
  const rowOf = (source: string): Row | undefined => rows.find((row) => row.source === source);
  return {
    at,
    github: await githubNumbers(db, rowOf('github'), wait),
    leetcode: copyFrom(rowOf('leetcode'), leetcode) ?? snapshotOfLeetcode(),
  };
}
