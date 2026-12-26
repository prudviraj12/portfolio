import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  packGithub,
  snapshotOfGithub,
  snapshotOfLeetcode,
  unpackGithub,
  unpackLeetcode,
} from '@/content/stats';
import githubFile from '@/content/stats/github.json';
import leetcodeFile from '@/content/stats/leetcode.json';
import { statsImport, type Github, type Stats } from '@/lib/stats';
import { storageHolder } from '@/server/db/holder';
import { schema } from '@/server/db';
import { createTestDatabase, type TestDatabase } from '../../helpers/db';
import { apiRequest, routeContext } from '../../helpers/http';

/** The cache Next.js keeps for all instances, reduced to what matters here: it keeps results and never errors. */
const cache = vi.hoisted(() => ({ kept: new Map<string, unknown>(), options: [] as unknown[] }));
vi.mock('next/cache', () => ({
  unstable_cache: (read: () => Promise<unknown>, key: string[], options: unknown) => async () => {
    cache.options.push(options);
    const name = key.join();
    if (!cache.kept.has(name)) cache.kept.set(name, await read());
    return cache.kept.get(name);
  },
}));

const LOGIN = 'prudviraj12';
const today = new Date().toISOString().slice(0, 10);
const SECRETS = ['person@example.org', 'Somebody', 'Secret plan', 'test-token'];

/** What GitHub's API would say. Single answers can be replaced. */
interface Answers {
  user?: () => Response;
  repositories?: () => Response;
  commits?: () => Response;
  graphql?: () => Response;
}
const good: Required<Answers> = {
  user: () => Response.json({ public_repos: 2, followers: 5, email: 'person@example.org' }),
  repositories: () =>
    Response.json([
      { private: false, language: 'Python', stargazers_count: 3, owner: { login: 'Somebody' } },
      { private: false, language: null, stargazers_count: 1 },
    ]),
  commits: () =>
    Response.json({
      total_count: 1,
      incomplete_results: false,
      items: [
        {
          commit: {
            author: { date: `${today}T09:00:00Z`, name: 'Somebody', email: 'person@example.org' },
            message: 'Secret plan',
          },
        },
      ],
    }),
  graphql: () =>
    Response.json({
      data: {
        user: {
          contributionsCollection: {
            totalCommitContributions: 4,
            contributionCalendar: { weeks: [{ contributionDays: [{ date: today, contributionCount: 6 }] }] },
          },
        },
      },
    }),
};
const refused = (status: number) => () => new Response('{"message":"no"}', { status });

function github(answers: Answers = {}) {
  const all = { ...good, ...answers };
  const asked = vi.fn(async (url: string, _options?: RequestInit) => {
    const { origin, pathname } = new URL(url);
    if (origin !== 'https://api.github.com') throw new Error(`Asked ${origin}`);
    if (pathname === '/graphql') return all.graphql();
    if (pathname.startsWith('/search')) return all.commits();
    return pathname.endsWith('/repos') ? all.repositories() : all.user();
  });
  vi.stubGlobal('fetch', asked);
  return asked;
}

/** A new process: nothing is remembered but the shared cache and the database. */
async function start() {
  vi.resetModules();
  const [stats, route] = await Promise.all([import('@/server/stats'), import('@/app/api/stats/route')]);
  return {
    ...stats,
    async api() {
      const answer = await route.GET(apiRequest('/api/stats'), routeContext());
      return { answer, stats: (await answer.json()) as Stats };
    },
  };
}

const withoutDatabase = (): void => {
  storageHolder().slot = { state: 'failed', reason: 'This test has no database.', retryAt: Infinity };
};
const numbers: Github = { repositories: 9, followers: 9, stars: 9, languages: { Go: 9 }, calendar: [] };

beforeEach(() => {
  cache.kept.clear();
  cache.options.length = 0;
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  withoutDatabase();
});

describe('the files in the repository', () => {
  it('hold public numbers of the right account with the day they were read', () => {
    const copy = snapshotOfGithub(LOGIN);
    expect(copy).toMatchObject({ origin: 'snapshot', stale: true, updated: githubFile.updated });
    expect(copy!.data.calendar.length).toBeGreaterThan(300);
    expect(copy!.data.calendar.reduce((sum, day) => sum + day.count, 0)).toBe(copy!.data.commits);
    expect(Date.parse(copy!.updated)).toBeLessThan(Date.now());
    expect(copy!.data.calendar.at(-1)!.date <= copy!.updated.slice(0, 10)).toBe(true);
  });
  it('are not shown for another account', () => {
    expect(snapshotOfGithub('somebody-else')).toBeNull();
    expect(unpackGithub({ login: LOGIN }, LOGIN)).toBeNull();
    expect(unpackGithub({ ...githubFile, days: [1, -4] }, LOGIN)).toBeNull();
  });
  it('survive packing and unpacking', () => {
    const calendar = [
      { date: '2026-02-28', count: 2 },
      { date: '2026-03-01', count: 0 },
    ];
    const packed = packGithub(LOGIN, '2026-03-01T10:00:00.000Z', { ...numbers, calendar, counts: 'commits' });
    expect(unpackGithub(packed, LOGIN)?.data).toEqual({ ...numbers, calendar, counts: 'commits' });
  });
  it('say nothing about LeetCode until the owner fills them in', () => {
    const untouched = leetcodeFile.data === null;
    expect(snapshotOfLeetcode() === null).toBe(untouched);
    expect(unpackLeetcode({ updated: null, data: null })).toBeNull();
    expect(unpackLeetcode({})).toBeNull();
    const data = { total: 6, easy: 3, medium: 2, hard: 1 };
    expect(unpackLeetcode({ updated: '2026-12-01', data })).toEqual({
      data,
      updated: '2026-12-01T00:00:00.000Z',
      origin: 'import',
      stale: false,
    });
    expect(unpackLeetcode({ updated: '2026-12-01', data: { ...data, total: 7 } })).toBeNull();
  });
});

describe('without a database', () => {
  it('works where the data folder cannot be written, as on Vercel', async () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'portfolio-stats-'));
    try {
      /* A file where the folder should be refuses every write, whatever the rights of this process. */
      writeFileSync(path.join(folder, 'data'), '');
      vi.stubEnv('DATA_DIR', path.join(folder, 'data'));
      storageHolder().slot = { state: 'idle' };
      github();
      const { api } = await start();
      const { stats, answer } = await api();
      expect(storageHolder().slot.state).toBe('failed');
      expect(answer.status).toBe(200);
      expect(stats.github).toMatchObject({
        origin: 'api',
        stale: false,
        data: { repositories: 2, stars: 4 },
      });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it('reads the official API, and keeps nothing but the numbers', async () => {
    const asked = github();
    const { api } = await start();
    const { answer, stats } = await api();
    expect(stats.github).toMatchObject({
      origin: 'api',
      data: {
        repositories: 2,
        followers: 5,
        stars: 4,
        languages: { Python: 1 },
        commits: 1,
        counts: 'commits',
      },
    });
    expect(stats.github!.data.calendar.at(-1)).toEqual({ date: today, count: 1 });
    expect(stats.leetcode).toEqual(snapshotOfLeetcode());
    for (const secret of SECRETS) expect(JSON.stringify(stats)).not.toContain(secret);
    expect(answer.headers.get('cache-control')).toMatch(/^public, .*s-maxage=300, stale-while-revalidate/);
    for (const [url] of asked.mock.calls) expect(url).not.toMatch(/leetcode/i);
  });

  it('asks GitHub once for all instances', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    const asked = github();
    const first = await start();
    const { stats } = await first.api();
    const calls = asked.mock.calls.length;
    const second = await start();
    expect((await second.readStats()).github).toEqual(stats.github);
    expect((await second.api()).stats.github).toEqual(stats.github);
    expect(asked).toHaveBeenCalledTimes(calls);
    expect(cache.options[0]).toEqual({ revalidate: 10_800 });
  });

  it('never lets a page wait for GitHub', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<never>(() => {})),
    );
    const { readStats } = await start();
    const before = performance.now();
    const { github: shown } = await readStats();
    expect(performance.now() - before).toBeLessThan(1_500);
    expect(shown).toEqual(snapshotOfGithub(LOGIN));
  });

  it.each([
    ['limited', () => github({ user: refused(429) })],
    ['refused', () => github({ user: refused(403) })],
    ['failing', () => github({ repositories: refused(502) })],
    ['sending nonsense', () => github({ user: () => Response.json({ public_repos: 'many' }) })],
    ['sending something that is not JSON', () => github({ user: () => new Response('<html>') })],
    [
      'offline',
      () => {
        const asked = vi.fn(async () => Promise.reject(new TypeError('fetch failed')));
        vi.stubGlobal('fetch', asked);
        return asked;
      },
    ],
  ])('shows the snapshot with its own date while GitHub is %s', async (_, answers) => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    const asked = answers();
    const { api } = await start();
    const { answer, stats } = await api();
    expect(answer.status).toBe(200);
    expect(stats.github).toEqual(snapshotOfGithub(LOGIN));
    expect(answer.headers.get('cache-control')).toContain('s-maxage=30,');
    /* And then leaves GitHub alone for a while. */
    const calls = asked.mock.calls.length;
    await api();
    expect(asked).toHaveBeenCalledTimes(calls);
    expect(cache.kept.size).toBe(0);
  });

  it('has nothing to show for another account while GitHub is offline, and says exactly that', async () => {
    vi.stubEnv('GITHUB_LOGIN', 'somebody-else');
    github({ user: refused(500) });
    const { api } = await start();
    expect((await api()).stats.github).toBeNull();
  });

  it('keeps the last known calendar, with its date, when only the calendar is missing', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    github({ commits: refused(403) });
    const { api } = await start();
    const { stats } = await api();
    const copy = snapshotOfGithub(LOGIN)!;
    expect(stats.github).toMatchObject({
      origin: 'api',
      stale: false,
      data: { repositories: 2, calendar: [], earlier: { updated: copy.updated, counts: copy.data.counts } },
    });
    expect(stats.github!.data.earlier!.calendar).toEqual(copy.data.calendar);
    expect(cache.kept.size).toBe(0);
  });

  it('does not count a search that GitHub gave up on', async () => {
    github({ commits: () => Response.json({ total_count: 0, incomplete_results: true, items: [] }) });
    const { api } = await start();
    expect((await api()).stats.github!.data.calendar).toEqual([]);
  });
});

describe('with a token', () => {
  beforeEach(() => vi.stubEnv('GITHUB_TOKEN', 'test-token'));

  it('shows all contributions', async () => {
    const asked = github();
    const { api } = await start();
    const { stats } = await api();
    expect(stats.github!.data).toMatchObject({
      counts: 'contributions',
      commits: 4,
      calendar: [{ date: today, count: 6 }],
    });
    expect(asked.mock.calls.map(([url]) => url)).not.toContainEqual(expect.stringContaining('/search'));
    expect(JSON.stringify(stats)).not.toContain('test-token');
  });
  it('falls back to public commits when the calendar cannot be read', async () => {
    github({ graphql: () => Response.json({ data: { user: null }, errors: [{ message: 'no' }] }) });
    const { api } = await start();
    expect((await api()).stats.github!.data).toMatchObject({ counts: 'commits', commits: 1 });
  });
  it('goes on without a token that GitHub refuses', async () => {
    const asked = github();
    asked.mockImplementationOnce(async () => new Response('{}', { status: 401 }));
    const { api } = await start();
    expect((await api()).stats.github!.data).toMatchObject({ repositories: 2, counts: 'commits' });
    const last = asked.mock.calls.at(-1)![1]!.headers as Record<string, string>;
    expect(last).not.toHaveProperty('Authorization');
    expect(vi.mocked(console.warn).mock.calls.flat().join()).not.toContain('test-token');
  });
});

describe('with a database', () => {
  let fixture: TestDatabase;
  beforeAll(async () => {
    fixture = await createTestDatabase();
  });
  afterAll(() => fixture.close());
  beforeEach(async () => {
    fixture.connect();
    await fixture.empty();
  });
  const saved = async () => (await fixture.db.select().from(schema.externalStat))[0];
  const longAgo = () => fixture.db.update(schema.externalStat).set({ checkedAt: new Date(0) });

  it('keeps the last good answer and does not ask again before it is old', async () => {
    const asked = github();
    const { api, readStats } = await start();
    const { stats } = await api();
    expect(await saved()).toMatchObject({ source: 'github', origin: 'api', status: 'ok' });
    const calls = asked.mock.calls.length;
    expect((await readStats()).github).toEqual(stats.github);
    await api();
    expect(asked).toHaveBeenCalledTimes(calls);
    for (const secret of SECRETS) expect(JSON.stringify(await saved())).not.toContain(secret);
  });

  it('prefers the last good answer to the snapshot while GitHub is offline', async () => {
    github();
    const { api } = await start();
    const { stats } = await api();
    await longAgo();
    const asked = github({ user: refused(500) });
    expect((await api()).stats.github).toEqual({ ...stats.github, stale: true });
    expect(await saved()).toMatchObject({ status: 'offline', origin: 'api' });
    await api();
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('does not lose the last calendar when a later answer comes without one', async () => {
    github();
    const { api } = await start();
    const { stats } = await api();
    for (let i = 0; i < 2; i++) {
      await longAgo();
      github({ commits: refused(429) });
      const { github: shown } = (await api()).stats;
      expect(shown).toMatchObject({ stale: false, data: { calendar: [] } });
      expect(shown!.data.earlier).toMatchObject({ updated: stats.github!.updated, commits: 1 });
    }
  });

  it('shows what the owner entered instead of asking GitHub, until it is taken back', async () => {
    const asked = github();
    const { api, readStats, saveStats, removeImport } = await start();
    await api();
    const calls = asked.mock.calls.length;
    await saveStats({ source: 'github', data: numbers, updated: '2026-01-02' });
    await longAgo();
    const own = { origin: 'import', updated: '2026-01-02T00:00:00.000Z', stale: false, data: numbers };
    expect((await readStats()).github).toEqual(own);
    expect((await api()).stats.github).toEqual(own);
    expect(asked).toHaveBeenCalledTimes(calls);

    await removeImport({ source: 'github' });
    expect((await api()).stats.github).toMatchObject({ origin: 'api', data: { repositories: 2 } });
    /* Only an import can be taken back. */
    await removeImport({ source: 'github' });
    expect(await saved()).toMatchObject({ origin: 'api' });
  });

  it('shows the LeetCode numbers of the owner and never asks for any', async () => {
    const asked = github();
    const { api, saveStats } = await start();
    const data = { total: 4, easy: 2, medium: 1, hard: 1, rating: 1500.5 };
    await saveStats({ source: 'leetcode', data });
    expect((await api()).stats.leetcode).toMatchObject({ origin: 'import', stale: false, data });
    for (const [url] of asked.mock.calls) expect(url).not.toMatch(/leetcode/i);
  });

  it('is not needed any more when it stops working', async () => {
    github();
    const { api } = await start();
    const query = vi.spyOn(fixture.db, 'select').mockImplementation(() => {
      throw new Error('gone');
    });
    try {
      const { answer, stats } = await api();
      expect(answer.status).toBe(200);
      expect(stats.github).toMatchObject({ origin: 'api', data: { repositories: 2 } });
    } finally {
      query.mockRestore();
    }
  });
});

describe('an import', () => {
  const data = { total: 6, easy: 3, medium: 2, hard: 1 };
  const works = (input: object) => statsImport.safeParse({ source: 'leetcode', data, ...input }).success;
  it('has to add up and cannot come from the future', () => {
    expect(works({})).toBe(true);
    expect(works({ updated: '2026-12-01' })).toBe(true);
    expect(works({ data: { ...data, hard: 2 } })).toBe(false);
    expect(works({ data: { ...data, easy: -3 } })).toBe(false);
    expect(works({ updated: '2999-01-01' })).toBe(false);
  });
});
