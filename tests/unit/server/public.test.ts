import { beforeAll, afterAll, beforeEach, it, expect, vi } from 'vitest';
import { SMTPServer } from 'smtp-server';
import { createTestDatabase, type TestDatabase } from '../../helpers/db';
import { apiRequest, routeContext } from '../../helpers/http';
import { POST as contact } from '@/app/api/contact/route';
import { POST as views } from '@/app/api/views/route';
import { POST as ask } from '@/app/api/assistant/route';
import { listMessages } from '@/server/contact';
import { readStats, saveStats } from '@/server/stats';
import { schema } from '@/server/db';
import { seedMissing } from '@/server/content/seed';
import { statsImport } from '@/lib/stats';
let fixture: TestDatabase;
beforeAll(async () => {
  fixture = await createTestDatabase();
});
afterAll(() => fixture.close());
beforeEach(async () => {
  fixture.connect();
  await fixture.empty();
});
const letter = {
  name: 'Test',
  email: 'test@example.org',
  purpose: 'Test',
  body: 'A local test',
  website: '',
  key: crypto.randomUUID(),
};
const send = (data: unknown) =>
  contact(apiRequest('/api/contact', { method: 'POST', body: data }), routeContext());
it('refuses spam, storage failures and excessive submissions', async () => {
  expect((await send({ ...letter, website: 'bot' })).status).toBe(422);
  fixture.disconnect();
  expect((await send(letter)).status).toBe(503);
  fixture.connect();
  for (let i = 0; i < 30; i++) await send({});
  expect((await send(letter)).status).toBe(429);
  expect(await fixture.db.select().from(schema.message)).toHaveLength(0);
});
it('notifies once through loopback SMTP and tolerates its loss', async () => {
  let received = 0;
  const server = new SMTPServer({
    disabledCommands: ['AUTH', 'STARTTLS'],
    onData(stream, _, done) {
      stream.on('end', () => {
        received++;
        done();
      });
      stream.resume();
    },
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.server.address();
  if (!address || typeof address === 'string') throw Error('No address');
  vi.stubEnv('SMTP_PORT', String(address.port));
  vi.stubEnv('SMTP_HOST', '127.0.0.1');
  vi.stubEnv('SMTP_FROM', 'test@example.org');
  vi.stubEnv('CONTACT_NOTIFY_TO', 'owner@example.org');
  try {
    const replies = await Promise.all([send(letter), send({ ...letter, key: crypto.randomUUID() })]);
    expect(replies.map((r) => r.status)).toEqual([200, 200]);
    expect(received).toBe(1);
    expect((await fixture.db.select().from(schema.message))[0]?.delivery).toBe('delivered');
  } finally {
    await new Promise<void>((resolve) => server.close(resolve));
  }
  expect(
    await (await send({ ...letter, key: crypto.randomUUID(), body: 'Another test' })).json(),
  ).toMatchObject({ delivery: 'failed', saved: true });
});
it('uses public excerpts and validates model citations against them', async () => {
  await seedMissing(fixture.db);
  const search = async (question: string, hosted = false) =>
    (
      await ask(apiRequest('/api/assistant', { method: 'POST', body: { question, hosted } }), routeContext())
    ).json();
  expect((await search('unavailablezzz')).docs).toEqual([]);
  expect((await search('education')).docs[0].href).toBe('/education');
  vi.stubEnv('ASSISTANT_API_KEY', 'test');
  vi.stubEnv('ASSISTANT_MODEL', 'test');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ content: [{ type: 'text', text: '[0,999]' }] })),
  );
  expect(await search('education', true)).toMatchObject({
    mode: 'Model-selected excerpts',
    docs: [{ href: '/education' }],
  });
});
it('stores allowlisted counters only when enabled', async () => {
  const count = (path: string) =>
    views(apiRequest('/api/views', { method: 'POST', body: JSON.stringify(path) }), routeContext());
  await count('/');
  vi.stubEnv('ANALYTICS', 'on');
  await count('/admin');
  await count('/?key=secret');
  await count('/');
  await count('/');
  expect(await fixture.db.select().from(schema.analyticsDaily)).toMatchObject([{ path: '/', count: 2 }]);
});
it('preserves snapshots during GitHub rate limits', async () => {
  await saveStats(
    { source: 'github', data: { repositories: 1, followers: 1, stars: 0, calendar: [], languages: {} } },
    'api',
  );
  await fixture.db.update(schema.externalStat).set({ checkedAt: new Date(0) });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('', { status: 429 })),
  );
  expect((await readStats(true)).github).toMatchObject({ stale: true, data: { repositories: 1 } });
  expect(statsImport.safeParse({ source: 'leetcode', data: { total: -1 } }).success).toBe(false);
});
it('explains in plain words what is wrong with a letter', async () => {
  const problems = async (change: object) => {
    const answer = await send({ ...letter, ...change });
    expect(answer.status).toBe(422);
    return Object.values(((await answer.json()) as { error: { fields: object } }).error.fields).join(' ');
  };
  const wrong = { name: '', email: 'nobody', purpose: 'a\r\nBcc: x@example.org', body: 'Hi' };
  for (const text of [await problems(wrong), await problems({ name: null, email: 1, purpose: 2, body: 3 })]) {
    expect(text).not.toMatch(/Invalid|expected|pattern|undefined|Too small/);
    expect(text).toMatch(/email address/);
  }
  expect(await fixture.db.select().from(schema.message)).toHaveLength(0);
});
it('refuses characters no database can store instead of failing', async () => {
  const answer = await send({ ...letter, body: 'A letter with \u0000 in it' });
  expect(answer.status).toBe(422);
  expect(await fixture.db.select().from(schema.message)).toHaveLength(0);
});
it('lists the newest messages and says when there are more', async () => {
  const row = (n: number) => ({
    name: 'Test',
    email: 'test@example.org',
    purpose: 'Test',
    body: String(n),
    idempotencyKey: String(n),
    contentHash: String(n),
    createdAt: new Date(n * 1_000),
  });
  await fixture.db.insert(schema.message).values([row(1), row(3), row(2)]);
  expect(await listMessages(2)).toMatchObject({ messages: [{ body: '3' }, { body: '2' }], more: true });
  expect(await listMessages(3)).toMatchObject({ messages: [{}, {}, {}], more: false });
});
it('asks only the official API for statistics, and leaves out what it did not get', async () => {
  const asked: string[] = [];
  const answer = (url: string) =>
    url.includes('/repos')
      ? [{ private: false, language: 'Python', stargazers_count: 2 }]
      : { public_repos: 1, followers: 3, email: 'person@example.org' };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      asked.push(new URL(url).origin);
      return Response.json(answer(url));
    }),
  );
  /* A calendar from an earlier version of the site must not stop the other numbers from being refreshed. */
  const calendar = [{ date: '2026-01-01', count: 4 }];
  await saveStats(
    { source: 'github', data: { repositories: 9, followers: 9, stars: 9, calendar, languages: {} } },
    'api',
  );
  await fixture.db.update(schema.externalStat).set({ checkedAt: new Date(0) });
  expect((await readStats(true)).github).toMatchObject({
    stale: false,
    data: { repositories: 1, followers: 3, stars: 2, languages: { Python: 1 }, calendar: [] },
  });
  expect(new Set(asked)).toEqual(new Set(['https://api.github.com']));
  expect(JSON.stringify(await fixture.db.select().from(schema.externalStat))).not.toContain('person@');
});
it('understands a model that thinks before it answers', async () => {
  await seedMissing(fixture.db);
  vi.stubEnv('ASSISTANT_API_KEY', 'test');
  vi.stubEnv('ASSISTANT_MODEL', 'test');
  const asked = vi.fn(async (_url: unknown, _options: { body: string }) =>
    Response.json({
      content: [
        { type: 'thinking', thinking: '', signature: '' },
        { type: 'text', text: '[0]' },
      ],
    }),
  );
  vi.stubGlobal('fetch', asked);
  const request = apiRequest('/api/assistant', {
    method: 'POST',
    body: { question: 'education', hosted: true },
  });
  expect(await (await ask(request, routeContext())).json()).toMatchObject({
    mode: 'Model-selected excerpts',
  });
  /* Thinking counts towards the limit, so a tiny one leaves nothing for the answer. */
  const { max_tokens: limit } = JSON.parse(asked.mock.calls[0]?.[1].body ?? '{}') as { max_tokens: number };
  expect(limit).toBeGreaterThanOrEqual(1_000);
});
it('counts public commits per day without a token, and keeps nothing but the dates', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const commit = (date: string) => ({
    sha: 'abc',
    commit: { author: { date, name: 'Somebody', email: 'person@example.org' }, message: 'Secret plan' },
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      Response.json(
        url.includes('/repos')
          ? [{ private: false, language: null, stargazers_count: 0 }]
          : url.includes('/search/commits')
            ? { total_count: 3, items: [commit(`${today}T09:00:00Z`), commit(`${today}T08:00:00Z`)] }
            : { public_repos: 1, followers: 0 },
      ),
    ),
  );
  await fixture.db.delete(schema.externalStat);
  const { github } = await readStats(true);
  expect(github?.data.counts).toBe('commits');
  expect(github?.data.calendar).toHaveLength(365);
  expect(github?.data.calendar.at(-1)).toEqual({ date: today, count: 2 });
  expect(github?.data.commits).toBe(2);
  const stored = JSON.stringify(await fixture.db.select().from(schema.externalStat));
  for (const secret of ['person@', 'Somebody', 'Secret']) expect(stored).not.toContain(secret);
});
