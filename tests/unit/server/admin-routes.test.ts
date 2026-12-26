import { readdirSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as assets from '@/app/api/admin/assets/route';
import * as content from '@/app/api/admin/content/route';
import * as messages from '@/app/api/admin/messages/route';
import * as preview from '@/app/api/admin/preview/route';
import * as session from '@/app/api/admin/session/route';
import * as stats from '@/app/api/admin/stats/route';
import { configureAuth, signIn, signInStranger } from '../../helpers/auth';
import { createTestDatabase, type TestDatabase } from '../../helpers/db';
import { apiRequest, routeContext } from '../../helpers/http';

const enable = vi.hoisted(() => vi.fn());
vi.mock('next/headers', () => ({ draftMode: async () => ({ enable, disable: vi.fn() }), headers: vi.fn() }));

type Handler = (
  request: ReturnType<typeof apiRequest>,
  context: ReturnType<typeof routeContext>,
) => Promise<Response>;
const MODULES: Record<string, object> = { assets, content, messages, preview, session, stats };
const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'];
const routes = Object.entries(MODULES).flatMap(([name, module]) =>
  Object.entries(module)
    .filter(([method]) => METHODS.includes(method))
    .map(([method, handler]) => ({ name, method, handler: handler as Handler })),
);

let database: TestDatabase;
beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(() => database.close());
beforeEach(async () => {
  database.connect();
  await database.empty();
  configureAuth();
});

it('covers every handler below api/admin', () => {
  const folder = path.resolve('src/app/api/admin');
  expect(readdirSync(folder).sort()).toEqual(Object.keys(MODULES).sort());
});

describe.each(routes)('$method /api/admin/$name', ({ name, method, handler }) => {
  const body = method === 'GET' ? undefined : { enabled: true };
  const call = async (cookie?: string, headers = {}) => {
    const options = { method, body, headers, ...(cookie === undefined ? {} : { cookie }) };
    const answer = await handler(apiRequest(`/api/admin/${name}`, options), routeContext());
    expect(answer.headers.get('cache-control')).toBe('private, no-store');
    return answer.status;
  };

  it('refuses everybody but the owner', async () => {
    expect(await call()).toBe(401);
    expect(await call('portfolio.session_token=made.up')).toBe(401);
    expect(await call(await signInStranger(database.db))).toBe(403);
    expect(enable).not.toHaveBeenCalled();
  });

  it('refuses the owner on another site', async () => {
    if (method === 'GET') return;
    const cookie = await signIn(database.db);
    expect(await call(cookie, { origin: 'https://other.example' })).toBe(403);
    expect(await call(cookie, { origin: null, 'sec-fetch-site': null })).toBe(403);
    expect(await call(cookie, { 'sec-fetch-site': 'same-site' })).toBe(403);
    expect(enable).not.toHaveBeenCalled();
  });

  it('refuses everybody while something is not configured', async () => {
    const cookie = await signIn(database.db);
    vi.stubEnv('OWNER_EMAILS', '');
    expect(await call(cookie)).toBe(503);
    configureAuth();
    vi.stubEnv('BETTER_AUTH_SECRET', 'short');
    expect(await call(cookie)).toBe(503);
    configureAuth();
    database.disconnect();
    expect(await call(cookie)).toBe(503);
    expect(enable).not.toHaveBeenCalled();
  });
});
