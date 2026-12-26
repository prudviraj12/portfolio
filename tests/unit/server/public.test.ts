import { publicDays } from '@/server/calendar';
import { beforeAll, afterAll, beforeEach, it, expect, vi } from 'vitest';
import { SMTPServer } from 'smtp-server';
import { createTestDatabase, type TestDatabase } from '../../helpers/db';
import { apiRequest, routeContext } from '../../helpers/http';
import { POST as contact } from '@/app/api/contact/route';
import { POST as views } from '@/app/api/views/route';
import { POST as ask } from '@/app/api/assistant/route';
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
it('reads exact public counts by ID and refuses missing tooltips', () => {
  const markup = '<td data-date="2026-01-01" id="contribution-day-component-1-2"></td>';
  expect(() => publicDays(markup)).toThrow();
  expect(
    publicDays(
      markup + '<tool-tip for="contribution-day-component-1-2">1 contribution on January 1st.</tool-tip>',
    ),
  ).toEqual([{ date: '2026-01-01', count: 1 }]);
});
