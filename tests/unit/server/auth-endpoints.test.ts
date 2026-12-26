import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/auth/[...all]/route';
import { auth } from '@/server/auth';
import { setOwnerPassword } from '@/server/auth/accounts';
import { account, session, user } from '@/server/db/schema';
import { adminRoute, json } from '@/server/http';
import {
  configureAuth,
  OWNER_EMAIL,
  passwordOf,
  signIn,
  signInStranger,
  STRANGER_EMAIL,
} from '../../helpers/auth';
import { createTestDatabase, type TestDatabase } from '../../helpers/db';
import { apiRequest, cookiesFrom, routeContext, TEST_ORIGIN } from '../../helpers/http';

type Options = NonNullable<Parameters<typeof apiRequest>[1]>;

let database: TestDatabase;

const params = (path: string) => routeContext({ all: (path.split('?')[0] ?? '').split('/') });
const post = (path: string, options: Options = {}) =>
  POST(apiRequest(`/api/auth/${path}`, { method: 'POST', body: {}, ...options }), params(path));
const get = (path: string, options: Options = {}) =>
  GET(apiRequest(`/api/auth/${path}`, options), params(path));

const adminRequest = adminRoute(() => json({}));
const statusWith = async (cookie: string) =>
  (await adminRequest(apiRequest('/api/admin/anything', { cookie }), routeContext())).status;

const errorOf = async (response: Response) => {
  const body = (await response.json()) as { error: { code: string; message: string; fields?: object } };
  return { status: response.status, ...body.error };
};

const right = { email: OWNER_EMAIL, password: passwordOf(OWNER_EMAIL) };
const wrong = { email: OWNER_EMAIL, password: 'not the password' };

beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(() => database.close());
beforeEach(async () => {
  vi.restoreAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  database.connect();
  await database.empty();
  configureAuth();
  await setOwnerPassword(database.db, right);
});

describe('signing in', () => {
  it('sets a protected cookie and keeps the token out of the answer', async () => {
    const response = await post('sign-in/email', { body: right });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    const [cookie = ''] = response.headers.getSetCookie();
    expect(cookie).toMatch(/^portfolio\.session_token=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Max-Age=604800/i);
    expect(await statusWith(cookiesFrom(response))).toBe(200);
    const [stored] = await database.db.select().from(session);
    expect(stored?.ipAddress ?? '').toBe('');
  });

  it('uses secure cookies in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const [cookie = ''] = (await post('sign-in/email', { body: right })).headers.getSetCookie();
    expect(cookie).toMatch(/^__Secure-portfolio\.session_token=/);
    expect(cookie).toMatch(/; Secure/i);
  });

  it('gives the same answer for a wrong password and an unknown address', async () => {
    const first = await errorOf(await post('sign-in/email', { body: wrong }));
    const second = await errorOf(await post('sign-in/email', { body: { ...wrong, email: STRANGER_EMAIL } }));
    expect(first).toMatchObject({ status: 401, code: 'wrong-sign-in' });
    expect(second).toEqual(first);
    expect(await database.db.$count(session)).toBe(0);
  });

  it('refuses the right password once the address is off the list', async () => {
    configureAuth(['somebody-else@example.test']);
    const error = await errorOf(await post('sign-in/email', { body: right }));
    expect(error).toMatchObject({ status: 403, code: 'not-owner' });
    expect(await database.db.$count(session)).toBe(0);
  });

  it('ties mistakes to fields', async () => {
    const error = await errorOf(await post('sign-in/email', { body: { email: 'nobody', password: '' } }));
    expect(error).toMatchObject({
      status: 422,
      fields: { email: 'Enter an email address.', password: 'Enter your password.' },
    });
  });

  it.each([
    [
      'from another site',
      { headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' } },
      403,
    ],
    ['without any origin', { headers: { origin: null, 'sec-fetch-site': null } }, 403],
    ['as a plain form', { headers: { 'content-type': 'application/x-www-form-urlencoded' } }, 415],
    ['with broken JSON', { body: '{' }, 400],
    ['with a huge body', { body: { ...right, padding: 'x'.repeat(20_000) } }, 413],
  ] as [string, Options, number][])('refuses a request %s', async (_name, options, status) => {
    expect((await post('sign-in/email', { body: right, ...options })).status).toBe(status);
    expect(await database.db.$count(session)).toBe(0);
  });
});

describe('the limit on sign-in attempts', () => {
  const attempts = async (count: number, options: Options) => {
    const statuses = await Promise.all(
      Array.from({ length: count }, async () => (await post('sign-in/email', options)).status),
    );
    return statuses.filter((status) => status === 429).length;
  };

  it('stops one visitor after ten attempts and leaves others alone', async () => {
    vi.stubEnv('TRUST_PROXY', 'on');
    const from = (address: string) => ({ headers: { 'x-forwarded-for': address } });
    expect(await attempts(14, { body: wrong, ...from('203.0.113.7') })).toBe(4);
    const refused = await post('sign-in/email', { body: right, ...from('203.0.113.7') });
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(500);
    expect((await post('sign-in/email', { body: right, ...from('203.0.113.8') })).status).toBe(200);
  });

  it('is wider while all visitors share one counter, and starts again after a success', async () => {
    expect(await attempts(29, { body: wrong })).toBe(0);
    expect((await post('sign-in/email', { body: right })).status).toBe(200);
    expect(await attempts(31, { body: wrong })).toBe(1);
  });
});

describe('what is not offered', () => {
  it('creates no account through any sign-up address', async () => {
    const body = { email: STRANGER_EMAIL, password: passwordOf(STRANGER_EMAIL), name: 'Stranger' };
    for (const path of ['sign-up/email', 'sign-up', 'sign-up/social', 'sign-up/anything/else']) {
      expect(await errorOf(await post(path, { body }))).toMatchObject({
        status: 403,
        code: 'sign-up-closed',
      });
      expect((await get(path)).status).toBe(403);
    }
    configureAuth([OWNER_EMAIL, STRANGER_EMAIL]);
    const direct = await (
      await auth()
    )?.handler(
      apiRequest('/api/auth/sign-up/email', { method: 'POST', body, headers: { origin: TEST_ORIGIN } }),
    );
    expect(direct?.ok).toBe(false);
    expect((await database.db.select().from(user)).map((row) => row.email)).toEqual([OWNER_EMAIL]);
  });

  it('answers 404 to everything else the library could do', async () => {
    const cookie = await signIn(database.db);
    const paths = ['change-email', 'delete-user', 'update-user', 'request-password-reset', 'reset-password'];
    const more = [
      'set-password',
      'link-social',
      'unlink-account',
      'revoke-session',
      'get-access-token',
      'nothing',
    ];
    for (const path of [...paths, ...more]) expect((await post(path, { cookie })).status).toBe(404);
    for (const path of ['get-session', 'list-sessions', 'list-accounts', 'ok', 'error', 'sign-in/email']) {
      expect((await get(path, { cookie })).status).toBe(404);
    }
  });

  it('answers 503 to everything while something is missing', async () => {
    vi.stubEnv('BETTER_AUTH_SECRET', '');
    for (const path of ['sign-in/email', 'sign-up/email', 'sign-out', 'nothing']) {
      const error = await errorOf(await post(path, { body: right }));
      expect(error).toMatchObject({ status: 503, code: 'not-configured' });
      expect(error.message).toContain('BETTER_AUTH_SECRET');
      expect(error.message).not.toContain('OWNER_EMAILS');
    }
    expect((await get('callback/github')).status).toBe(503);
  });
});

describe('a signed-in owner', () => {
  it('can sign out', async () => {
    const cookie = await signIn(database.db);
    const response = await post('sign-out', { cookie });
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.getSetCookie().join()).toMatch(/session_token=;.*max-age=0/i);
    expect(await statusWith(cookie)).toBe(401);
  });

  it('can change the password, which ends every other session', async () => {
    const elsewhere = cookiesFrom(await post('sign-in/email', { body: right }));
    const cookie = cookiesFrom(await post('sign-in/email', { body: right }));
    const newPassword = 'a much longer new password';
    const change = (body: object) => post('change-password', { cookie, body });

    expect(await errorOf(await change({ currentPassword: 'wrong', newPassword }))).toMatchObject({
      status: 422,
      fields: { currentPassword: 'This is not your current password.' },
    });
    expect(
      await errorOf(await change({ currentPassword: right.password, newPassword: 'short' })),
    ).toMatchObject({
      status: 422,
      fields: { newPassword: 'Use at least 12 characters.' },
    });

    const response = await change({ currentPassword: right.password, newPassword });
    expect(await response.json()).toEqual({ ok: true });
    expect(await statusWith(cookiesFrom(response))).toBe(200);
    expect(await statusWith(elsewhere)).toBe(401);
    expect((await post('sign-in/email', { body: right })).status).toBe(401);
    expect((await post('sign-in/email', { body: { ...right, password: newPassword } })).status).toBe(200);
  });

  it('can sign out everywhere else', async () => {
    const elsewhere = cookiesFrom(await post('sign-in/email', { body: right }));
    const cookie = cookiesFrom(await post('sign-in/email', { body: right }));
    expect((await post('revoke-other-sessions', { cookie })).status).toBe(200);
    expect(await statusWith(elsewhere)).toBe(401);
    expect(await statusWith(cookie)).toBe(200);
  });

  it('is required for both', async () => {
    const stranger = await signInStranger(database.db);
    const body = { currentPassword: passwordOf(STRANGER_EMAIL), newPassword: 'a much longer new password' };
    for (const path of ['change-password', 'revoke-other-sessions']) {
      expect((await post(path, { body })).status).toBe(401);
      expect((await post(path, { body, cookie: stranger })).status).toBe(403);
    }
  });
});

describe('signing in with GitHub', () => {
  /** Stands in for github.com. Anything else that tries to reach the network fails the test. */
  function pretendGithub(profile: { id: number; email: string; verified: boolean }): void {
    vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
      const url = new URL(input instanceof Request ? input.url : input);
      const address = `${url.host}${url.pathname}`;
      if (address === 'github.com/login/oauth/access_token') {
        return Response.json({ access_token: 'pretend-token', token_type: 'bearer', scope: 'user:email' });
      }
      if (address === 'api.github.com/user') {
        return Response.json({
          id: profile.id,
          login: 'invented',
          name: 'Invented',
          email: null,
          avatar_url: '',
        });
      }
      if (address === 'api.github.com/user/emails') {
        return Response.json([{ email: profile.email, primary: true, verified: profile.verified }]);
      }
      throw new Error(`Unexpected request to ${address}`);
    });
  }

  async function start(): Promise<{ cookie: string; state: string }> {
    const response = await post('sign-in/social', { body: { provider: 'github' } });
    expect(response.status).toBe(200);
    const { url } = (await response.json()) as { url: string };
    const target = new URL(url);
    expect(target.origin + target.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(target.searchParams.get('redirect_uri')).toBe(`${TEST_ORIGIN}/api/auth/callback/github`);
    expect(target.searchParams.get('scope')).toBe('user:email');
    return { cookie: cookiesFrom(response), state: target.searchParams.get('state') ?? '' };
  }

  /** GitHub sends the browser back with an ordinary cross-site navigation. */
  const comeBack = ({ cookie, state }: { cookie: string; state: string }) =>
    get(`callback/github?code=pretend-code&state=${encodeURIComponent(state)}`, {
      cookie,
      headers: { 'sec-fetch-site': 'cross-site' },
    });

  beforeEach(() => {
    vi.stubEnv('GITHUB_CLIENT_ID', 'invented-client');
    vi.stubEnv('GITHUB_CLIENT_SECRET', 'invented-client-secret');
  });

  it('is switched off without its settings', async () => {
    vi.stubEnv('GITHUB_CLIENT_SECRET', '');
    const error = await errorOf(await post('sign-in/social', { body: { provider: 'github' } }));
    expect(error).toMatchObject({ status: 503, code: 'not-configured' });
  });

  it('links the owner by confirmed address and stores no GitHub token', async () => {
    pretendGithub({ id: 1, email: OWNER_EMAIL, verified: true });
    const response = await comeBack(await start());
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('/admin');
    expect(await statusWith(cookiesFrom(response))).toBe(200);
    const linked = (await database.db.select().from(account)).find((row) => row.providerId === 'github');
    expect(linked).toMatchObject({ accountId: '1', accessToken: null, refreshToken: null, idToken: null });

    expect((await comeBack(await start())).headers.get('location')).toBe('/admin');
    expect(await database.db.$count(account)).toBe(2);
  });

  it.each([
    ['somebody else', { id: 2, email: STRANGER_EMAIL, verified: true }],
    ['the owner address when GitHub has not confirmed it', { id: 3, email: OWNER_EMAIL, verified: false }],
  ])('refuses %s', async (_name, profile) => {
    pretendGithub(profile);
    const response = await comeBack(await start());
    expect(response.headers.get('location')).toMatch(/\/admin\/sign-in\?error=/);
    expect(cookiesFrom(response)).not.toContain('session_token');
    expect(await database.db.$count(session)).toBe(0);
    expect(await database.db.$count(user)).toBe(1);
    expect(await database.db.$count(account)).toBe(1);
  });

  it('refuses a linked account once its address is off the list', async () => {
    pretendGithub({ id: 1, email: OWNER_EMAIL, verified: true });
    await comeBack(await start());
    await database.db.delete(session);
    configureAuth(['somebody-else@example.test']);
    const response = await comeBack(await start());
    expect(response.headers.get('location')).toMatch(/\/admin\/sign-in\?error=/);
    expect(await database.db.$count(session)).toBe(0);
  });

  it('refuses an answer nobody asked for', async () => {
    pretendGithub({ id: 1, email: OWNER_EMAIL, verified: true });
    const { state } = await start();
    for (const attempt of [
      { cookie: '', state },
      { cookie: '', state: 'invented' },
    ]) {
      const response = await comeBack(attempt);
      expect(response.headers.get('location')).toMatch(/\/admin\/sign-in\?error=/);
    }
    expect(await database.db.$count(session)).toBe(0);
  });
});
