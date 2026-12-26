import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as readSession } from '@/app/api/admin/session/route';
import { auth, authStatus, getOwner, requireOwnerPage } from '@/server/auth';
import { OwnerAccountError, setOwnerPassword } from '@/server/auth/accounts';
import { account, session, user } from '@/server/db/schema';
import { adminRoute, json } from '@/server/http';
import {
  configureAuth,
  expireSessions,
  OWNER_EMAIL,
  passwordOf,
  signIn,
  signInStranger,
  STRANGER_EMAIL,
} from '../../helpers/auth';
import { createTestDatabase, type TestDatabase } from '../../helpers/db';
import { apiRequest, cookiesFrom, routeContext } from '../../helpers/http';

const page = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({ headers: () => Promise.resolve(page.headers) }));

const DAY = 24 * 60 * 60 * 1_000;

let database: TestDatabase;
const handler = vi.fn(() => json({ done: true }));
const route = adminRoute(handler);

const call = (options: Parameters<typeof apiRequest>[1] = {}) =>
  route(apiRequest('/api/admin/anything', options), routeContext());

const errorOf = async (response: Response) => {
  const body = (await response.json()) as { error: { code: string; message: string } };
  return { status: response.status, ...body.error };
};

beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(() => database.close());
beforeEach(async () => {
  vi.restoreAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  handler.mockClear();
  page.headers = new Headers();
  database.connect();
  await database.empty();
  configureAuth();
});

describe('configuration', () => {
  it('names everything that is missing and lets nobody in', async () => {
    const cookie = await signIn(database.db);
    vi.stubEnv('BETTER_AUTH_SECRET', '');
    vi.stubEnv('OWNER_EMAILS', '');
    database.disconnect();
    const missing = ['BETTER_AUTH_SECRET', 'OWNER_EMAILS', 'storage'];
    expect(await authStatus()).toEqual({ ready: false, missing, githubSignIn: false });
    expect(await auth()).toBeNull();

    const error = await errorOf(await call({ cookie }));
    expect(error).toMatchObject({ status: 503, code: 'not-configured' });
    for (const name of missing) expect(error.message).toContain(name);
    expect(handler).not.toHaveBeenCalled();
  });

  it('treats a short secret as missing without repeating it', async () => {
    vi.stubEnv('BETTER_AUTH_SECRET', 'only-31-characters-long-secret-');
    expect((await authStatus()).missing).toEqual(['BETTER_AUTH_SECRET']);
    const { status, message } = await errorOf(await call());
    expect(status).toBe(503);
    expect(message).toContain('at least 32 characters');
    expect(message).not.toContain('only-31');
  });

  it('ignores entries in OWNER_EMAILS that are not addresses', async () => {
    vi.stubEnv('OWNER_EMAILS', ' , nobody, *');
    expect((await authStatus()).missing).toEqual(['OWNER_EMAILS']);
  });

  it('is not built while the site is built', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    expect(await auth()).toBeNull();
  });
});

describe('adminRoute', () => {
  it('lets the owner in and tells the handler who it is', async () => {
    const response = await call({ cookie: await signIn(database.db) });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({ owner: expect.objectContaining({ email: OWNER_EMAIL }) as object }),
    );
  });

  it('answers 401 without a session or with an invented one', async () => {
    expect(await errorOf(await call())).toMatchObject({ status: 401, code: 'signed-out' });
    const forged = 'portfolio.session_token=abc.def';
    expect(await errorOf(await call({ cookie: forged }))).toMatchObject({ status: 401, code: 'signed-out' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('answers 401 to an expired session and removes its cookie', async () => {
    const cookie = await signIn(database.db);
    await expireSessions(database.db);
    const response = await call({ cookie });
    expect(response.headers.getSetCookie().join()).toMatch(/session_token=;.*max-age=0/i);
    expect(await errorOf(response)).toMatchObject({ status: 401, code: 'signed-out' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('answers 403 to a valid session of somebody else', async () => {
    const cookie = await signInStranger(database.db);
    expect(await errorOf(await call({ cookie }))).toMatchObject({ status: 403, code: 'not-owner' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('locks a removed address out with the very next request', async () => {
    const cookie = await signIn(database.db);
    expect((await call({ cookie })).status).toBe(200);
    configureAuth(['somebody-else@example.test']);
    expect((await call({ cookie })).status).toBe(403);
  });

  it('refuses changes that come from another site, even with a valid session', async () => {
    const cookie = await signIn(database.db);
    const foreign = { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' };
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const error = await errorOf(await call({ method, cookie, headers: foreign }));
      expect(error).toMatchObject({ status: 403, code: 'cross-site' });
    }
    expect(handler).not.toHaveBeenCalled();
    expect((await call({ method: 'POST', cookie })).status).toBe(200);
  });

  it('renews a session that is more than a day old', async () => {
    const cookie = await signIn(database.db);
    expect((await call({ cookie })).headers.getSetCookie()).toEqual([]);

    await database.db.update(session).set({ expiresAt: new Date(Date.now() + 5 * DAY) });
    const response = await call({ cookie });
    expect(cookiesFrom(response)).toContain('session_token=');
    const [row] = await database.db.select().from(session);
    expect((row?.expiresAt.getTime() ?? 0) - Date.now()).toBeGreaterThan(6.9 * DAY);
  });

  it('does not say "signed out" when the database is what failed', async () => {
    const cookie = await signIn(database.db);
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(database.db, 'select').mockImplementation(() => {
      throw new Error('params: owner@example.test');
    });
    const { status } = await call({ cookie });
    expect(status).toBeGreaterThanOrEqual(500);
    expect(log.mock.calls.flat().join(' ')).not.toContain('example.test');
  });

  it('serves the session endpoint', async () => {
    const cookie = await signIn(database.db);
    const response = await readSession(apiRequest('/api/admin/session', { cookie }), routeContext());
    const body = (await response.json()) as { owner: object; expiresAt: string };
    expect(body.owner).toEqual({ email: OWNER_EMAIL, name: 'Owner' });
    expect(new Date(body.expiresAt).getTime()).toBeGreaterThan(Date.now() + 6 * DAY);
  });
});

describe('pages', () => {
  const visit = (cookie?: string) => {
    page.headers = new Headers(cookie === undefined ? {} : { cookie });
  };

  it('know the owner', async () => {
    visit(await signIn(database.db));
    expect(await getOwner()).toMatchObject({ email: OWNER_EMAIL });
    expect(await requireOwnerPage()).toMatchObject({ email: OWNER_EMAIL });
  });

  it('send everybody else to the sign-in page', async () => {
    const stranger = await signInStranger(database.db);
    for (const cookie of [undefined, stranger]) {
      visit(cookie);
      expect(await getOwner()).toBeNull();
      await expect(requireOwnerPage()).rejects.toMatchObject({
        digest: expect.stringContaining('/admin/sign-in') as string,
      });
    }
  });

  it('do the same when nothing is configured or the session cannot be checked', async () => {
    visit(await signIn(database.db));
    vi.stubEnv('OWNER_EMAILS', '');
    await expect(requireOwnerPage()).rejects.toMatchObject({ digest: expect.any(String) as string });

    configureAuth();
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(database.db, 'select').mockImplementation(() => {
      throw new Error('params: owner@example.test');
    });
    expect(await getOwner()).toBeNull();
    expect(log.mock.calls.flat().join(' ')).not.toContain('example.test');
  });
});

describe('the owner account', () => {
  it('is created once, then only gets a new password and loses its sessions', async () => {
    const { db } = database;
    const cookie = await signIn(db);
    expect(
      await setOwnerPassword(db, { email: ` ${OWNER_EMAIL.toUpperCase()} `, password: 'x'.repeat(12) }),
    ).toBe('updated');
    expect((await call({ cookie })).status).toBe(401);
    expect(await db.$count(user)).toBe(1);
    const accounts = await db.select().from(account);
    expect(accounts).toHaveLength(1);
    expect(accounts[0]?.password).not.toContain('x'.repeat(12));
  });

  it('cannot be made for an address that is not on the list, or with a short password', async () => {
    const attempts = [
      { email: STRANGER_EMAIL, password: passwordOf(STRANGER_EMAIL) },
      { email: OWNER_EMAIL, password: 'x'.repeat(11) },
      { email: OWNER_EMAIL, password: 'x'.repeat(129) },
    ];
    for (const attempt of attempts) {
      await expect(setOwnerPassword(database.db, attempt)).rejects.toBeInstanceOf(OwnerAccountError);
    }
    expect(await database.db.$count(user)).toBe(0);
  });

  it('is the only one Better Auth will store', async () => {
    const context = await (await auth())?.$context;
    const stranger = { email: STRANGER_EMAIL, name: 'Stranger', emailVerified: true };
    expect(await context?.internalAdapter.createUser(stranger, { method: 'test' })).toBeNull();
    await signIn(database.db);
    const [owner] = await database.db.select().from(user).where(eq(user.email, OWNER_EMAIL));
    expect(await context?.internalAdapter.updateUser(owner?.id ?? '', { email: STRANGER_EMAIL })).toBeNull();
    configureAuth([STRANGER_EMAIL]);
    expect(await context?.internalAdapter.createSession(owner?.id ?? '')).toBeNull();
    expect((await database.db.select().from(user)).map((row) => row.email)).toEqual([OWNER_EMAIL]);
  });
});
