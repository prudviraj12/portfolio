// @vitest-environment node
import '../../helpers/setup-node';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as getSession } from '@/app/api/admin/session/route';
import { POST as postAuth } from '@/app/api/auth/[...all]/route';
import { adminApi, ApiError, authApi } from '@/features/admin/ui/api';
import { setOwnerPassword } from '@/server/auth/accounts';
import { configureAuth, OWNER_EMAIL, passwordOf } from '../../helpers/auth';
import { createTestDatabase, type TestDatabase } from '../../helpers/db';
import { apiRequest, cookiesFrom, routeContext, TEST_ORIGIN } from '../../helpers/http';

/**
 * The request helper of the dashboard against the real route handlers, to prove that both sides mean the same
 * addresses, bodies and error format.
 */

let database: TestDatabase;
let cookie = '';
const assign = vi.fn();

/** What a browser would do: send the cookies along and keep the ones that come back. */
const browser: typeof fetch = async (input, { method = 'GET', body } = {}) => {
  const { pathname } = new URL(String(input), TEST_ORIGIN);
  const request = apiRequest(pathname, { method, body: body ?? undefined, ...(cookie && { cookie }) });
  const response = pathname.startsWith('/api/auth/')
    ? await postAuth(request, routeContext({ all: pathname.split('/').slice(3) }))
    : await getSession(request, routeContext());
  if (response.headers.getSetCookie().length > 0) cookie = cookiesFrom(response);
  return response;
};

async function failure(request: Promise<unknown>): Promise<ApiError> {
  const error: unknown = await request.then(
    () => new Error('The request was expected to fail'),
    (reason: unknown) => reason,
  );
  if (!(error instanceof ApiError)) throw error;
  return error;
}

const signIn = (password: string, email = OWNER_EMAIL) => authApi.post('/sign-in/email', { email, password });

beforeAll(async () => {
  database = await createTestDatabase();
  configureAuth();
  await setOwnerPassword(database.db, { email: OWNER_EMAIL, password: passwordOf(OWNER_EMAIL) });
});
afterAll(() => database.close());

beforeEach(() => {
  configureAuth();
  cookie = '';
  vi.stubGlobal('fetch', browser);
  vi.stubGlobal('window', { location: { pathname: '/admin/stats', search: '', assign: assign.mockReset() } });
});

describe('the dashboard and the sign-in endpoints', () => {
  it('sign in, read the session and sign out', async () => {
    await expect(signIn(passwordOf(OWNER_EMAIL))).resolves.toEqual({ ok: true });
    await expect(adminApi.get('/session')).resolves.toMatchObject({ owner: { email: OWNER_EMAIL } });
    await expect(authApi.post('/sign-out')).resolves.toEqual({ ok: true });
    expect(await failure(adminApi.get('/session'))).toMatchObject({ status: 401, code: 'signed-out' });
    expect(assign).toHaveBeenCalledExactlyOnceWith('/admin/sign-in?next=%2Fadmin%2Fstats');
  });

  it('give the same answer for a wrong password and an unknown address, and send nobody away', async () => {
    const wrong = await failure(signIn('not the password'));
    const unknown = await failure(signIn('not the password', 'nobody@example.test'));
    expect(wrong).toMatchObject({ status: 401, message: 'The email address or the password is not right.' });
    expect([unknown.status, unknown.code, unknown.message]).toEqual([
      wrong.status,
      wrong.code,
      wrong.message,
    ]);
    expect(assign).not.toHaveBeenCalled();
  });

  it('name the field that has a problem', async () => {
    const { status, fields } = await failure(signIn('something', 'not an address'));
    expect(status).toBe(422);
    expect(Object.keys(fields)).toEqual(['email']);
  });

  it('say which settings are missing', async () => {
    vi.stubEnv('OWNER_EMAILS', '');
    const { code, message } = await failure(signIn(passwordOf(OWNER_EMAIL)));
    expect(code).toBe('not-configured');
    expect(message).toContain('OWNER_EMAILS');
  });
});
