import 'server-only';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { github, leetcode, type Stats, type statsImport } from '@/lib/stats';
import { env } from './env';
import { getDb, schema } from './db';
const table = schema.externalStat;
export async function saveStats(
  { source, data }: z.infer<typeof statsImport>,
  origin: 'api' | 'import' = 'import',
) {
  const db = await getDb();
  if (!db) throw Error('Storage unavailable');
  const record = {
    source,
    data,
    origin,
    fetchedAt: new Date(),
    checkedAt: new Date(),
    status: 'ok',
    message: null,
  };
  const write = db.insert(table).values(record);
  await write.onConflictDoUpdate({
    target: table.source,
    set: record,
    setWhere: origin === 'api' ? eq(table.origin, 'api') : undefined,
  });
}
const DAY = 86_400_000;
const isoDay = (time: number): string => new Date(time).toISOString().slice(0, 10);
/**
 * Public commits per day from GitHub's official commit search, which works without a token. Only the dates are read:
 * names, addresses and messages in the answer are dropped by the schema.
 */
async function publicCommits(login: string, query: (path: string) => Promise<unknown>) {
  const answer = z.object({
    total_count: z.int().nonnegative(),
    items: z.array(z.object({ commit: z.object({ author: z.object({ date: z.string() }) }) })),
  });
  const today = Date.parse(isoDay(Date.now()));
  let first = today - 364 * DAY;
  const perDay = new Map<string, number>();
  let total = 0;
  /* The search gives out 1000 results at most, newest first. */
  for (let page = 1; page <= 10; page++) {
    const { total_count, items } = answer.parse(
      await query(
        `search/commits?q=author:${login}+author-date:%3E%3D${isoDay(first)}&sort=author-date&order=desc&per_page=100&page=${page}`,
      ),
    );
    total = total_count;
    for (const { commit } of items) {
      const day = commit.author.date.slice(0, 10);
      perDay.set(day, (perDay.get(day) ?? 0) + 1);
    }
    if (items.length < 100) break;
    /* More than can be read: the calendar starts after the last day that may be incomplete. */
    if (page === 10 && total > 1000) first = Date.parse(items.at(-1)!.commit.author.date.slice(0, 10)) + DAY;
  }
  if (!Number.isFinite(first)) return null;
  const calendar = [];
  for (let day = first; day <= today; day += DAY)
    calendar.push({ date: isoDay(day), count: perDay.get(isoDay(day)) ?? 0 });
  return { calendar, commits: calendar.reduce((sum, day) => sum + day.count, 0) };
}
async function fetchPublic() {
  const login = encodeURIComponent(env.githubLogin);
  const token = env.githubToken;
  const signal = AbortSignal.timeout(9000);
  async function query(path: string, body?: object) {
    const r = await fetch('https://api.github.com/' + path, {
      headers: { 'User-Agent': 'PR-portfolio', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      signal,
      cache: 'no-store',
      redirect: 'error',
      ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    });
    if (!r.ok) throw Error([403, 429].includes(r.status) ? 'limited' : 'offline');
    return r.json();
  }
  const user = z
    .object({ public_repos: z.number(), followers: z.number() })
    .parse(await query('users/' + login));
  const languages = new Map<string, number>();
  let stars = 0;
  for (let i = 1; i <= Math.ceil(user.public_repos / 100); i++) {
    const repos = z
      .array(
        z.object({
          private: z.literal(false),
          language: z.string().nullable(),
          stargazers_count: z.number(),
        }),
      )
      .parse(await query('users/' + login + '/repos?type=owner&per_page=100&page=' + i));
    for (const repo of repos) {
      stars += repo.stargazers_count;
      if (repo.language) languages.set(repo.language, (languages.get(repo.language) ?? 0) + 1);
    }
  }
  const data = github.parse({
    repositories: user.public_repos,
    followers: user.followers,
    stars,
    languages: Object.fromEntries(languages),
    calendar: [],
  });
  /* The full contribution calendar is only part of GraphQL, which needs a token. */
  if (token) {
    const result = await query('graphql', {
      query:
        'query($login:String!){user(login:$login){contributionsCollection{totalCommitContributions contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}',
      variables: { login: env.githubLogin },
    });
    const collection = result.data?.user?.contributionsCollection;
    if (!collection) throw Error('limited');
    data.commits = collection.totalCommitContributions;
    data.calendar = collection.contributionCalendar.weeks.flatMap(
      (w: { contributionDays: { date: string; contributionCount: number }[] }) =>
        w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount })),
    );
    data.counts = 'contributions';
  } else {
    /* Losing the calendar is no reason to lose the other numbers. */
    const found = await publicCommits(login, query).catch(() => null);
    if (found) Object.assign(data, found, { counts: 'commits' });
  }
  data.calendar = data.calendar.slice(-366);
  return github.parse(data);
}
let current: Promise<void> | undefined;
async function refresh() {
  const db = await getDb();
  if (!db) return;
  try {
    const data = await fetchPublic();
    await saveStats({ source: 'github', data }, 'api');
  } catch (error) {
    const record = {
      source: 'github',
      checkedAt: new Date(),
      status: error instanceof Error && error.message === 'limited' ? 'limited' : 'offline',
    };
    await db
      .insert(table)
      .values(record)
      .onConflictDoUpdate({ target: table.source, set: record, setWhere: eq(table.origin, 'api') });
  }
}
export async function readStats(update = false): Promise<Stats> {
  const db = await getDb();
  if (!db) return { github: null, leetcode: null };
  const rows = await db.select().from(table);
  const git = rows.find((r) => r.source === 'github');
  if (
    update &&
    git?.origin !== 'import' &&
    Date.now() - (git?.checkedAt?.getTime() ?? 0) > (git?.status === 'offline' ? 900000 : 3600000)
  ) {
    current ??= refresh().finally(() => {
      current = undefined;
    });
    await current;
    return readStats();
  }
  function extract<T>(source: string, validator: z.ZodType<T>) {
    const row = rows.find((r) => r.source === source);
    const parsed = validator.safeParse(row?.data);
    return row?.fetchedAt && parsed.success
      ? {
          data: parsed.data,
          updated: row.fetchedAt.toISOString(),
          origin: row.origin,
          stale: row.status !== 'ok',
        }
      : null;
  }
  return { github: extract('github', github), leetcode: extract('leetcode', leetcode) };
}
