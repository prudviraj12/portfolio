import { publicCalendar } from './calendar';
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
  if (!token) {
    data.calendar = await publicCalendar(login, signal).catch(() => []);
  } else {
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
    if (!data.calendar.length) {
      const [old] = await db.select().from(table).where(eq(table.source, 'github'));
      if (github.safeParse(old?.data).data?.calendar.length) throw Error('offline');
    }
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
