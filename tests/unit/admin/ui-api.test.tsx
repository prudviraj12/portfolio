// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  adminApi,
  ApiError,
  authApi,
  describeError,
  formatDate,
  formatDateTime,
  hasUnsavedChanges,
  leaveOnPurpose,
  plural,
  safeReturnPath,
  SESSION_ENDED_EVENT,
  signInPath,
  useUnsavedChanges,
} from '@/features/admin/ui';

const answer = (body: unknown, init: ResponseInit = {}): Response =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init.headers },
  });

async function failure(request: Promise<unknown>): Promise<ApiError> {
  const error: unknown = await request.then(
    () => new Error('The request was expected to fail'),
    (reason: unknown) => reason,
  );
  if (!(error instanceof ApiError)) throw error;
  return error;
}

describe('adminApi', () => {
  const send = vi.fn<typeof fetch>();
  const assign = vi.fn();

  /** The one request that was made, as the server would see it. */
  function sent(): { url: string; init: RequestInit; headers: Headers } {
    expect(send).toHaveBeenCalledTimes(1);
    const [url, init = {}] = send.mock.calls[0]!;
    return { url: String(url), init, headers: new Headers(init.headers) };
  }

  beforeEach(() => {
    send.mockReset();
    assign.mockReset();
    vi.stubGlobal('fetch', send);
    vi.stubGlobal('location', { pathname: '/admin/messages', search: '?status=unread', assign });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends JSON to the admin address with the session and without any cache', async () => {
    send.mockResolvedValue(answer({ version: 4 }));
    await expect(adminApi.put('/content/project/ledgerly', { version: 3 })).resolves.toEqual({ version: 4 });
    const { url, init, headers } = sent();
    expect(url).toBe('/api/admin/content/project/ledgerly');
    expect(init).toMatchObject({
      method: 'PUT',
      body: '{"version":3}',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  it('lets the browser describe an upload', async () => {
    send.mockResolvedValue(answer({ id: 'a' }));
    const form = new FormData();
    form.set('alt', 'Certificate');
    await adminApi.post('/assets', form);
    const { init, headers } = sent();
    expect(init.body).toBe(form);
    expect(headers.has('Content-Type')).toBe(false);
  });

  it('accepts an answer without content', async () => {
    send.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(adminApi.delete('/messages/1')).resolves.toBeUndefined();
  });

  it('turns the error format of the server into something a form can use', async () => {
    send.mockResolvedValue(
      answer(
        {
          error: {
            code: 'invalid',
            message: 'Some fields need attention.',
            fields: { 'links.0.url': 'Use https.', odd: 3 },
          },
        },
        { status: 422 },
      ),
    );
    const error = await failure(adminApi.put('/content/contact/main', {}));
    expect(error).toMatchObject({ status: 422, code: 'invalid', message: 'Some fields need attention.' });
    expect(error.fields).toEqual({ 'links.0.url': 'Use https.' });
  });

  it('says how long to wait', async () => {
    const body = { error: { code: 'rate-limited', message: 'Too many requests.' } };
    send.mockResolvedValue(answer(body, { status: 429, headers: { 'Retry-After': '30' } }));
    expect((await failure(adminApi.post('/stats/refresh'))).retryAfter).toBe(30);
  });

  it('stays understandable when the answer is not from the API', async () => {
    send.mockResolvedValue(answer('<!doctype html><h1>Bad gateway</h1>', { status: 502 }));
    const error = await failure(adminApi.get('/messages'));
    expect(error).toMatchObject({ status: 502, code: 'unexpected-answer' });
    expect(error.message).toContain('error 502');
    expect(error.message).not.toContain('<');
  });

  it('does not take a page for a successful answer', async () => {
    send.mockResolvedValue(answer('<!doctype html>', { status: 200 }));
    expect((await failure(adminApi.get('/messages'))).code).toBe('unexpected-answer');
  });

  it('checks the answer when asked to', async () => {
    send.mockResolvedValue(answer({ unread: 'many' }));
    const parse = (data: unknown): number => {
      if (
        typeof data !== 'object' ||
        data === null ||
        !('unread' in data) ||
        typeof data.unread !== 'number'
      ) {
        throw new TypeError('unread is not a number');
      }
      return data.unread;
    };
    expect((await failure(adminApi.get('/messages', { parse }))).code).toBe('unexpected-answer');
  });

  it('never repeats a change, and admits that the result is unknown', async () => {
    send.mockRejectedValue(new TypeError('Failed to fetch'));
    const error = await failure(adminApi.post('/content/project/ledgerly/publish', {}));
    expect(send).toHaveBeenCalledTimes(1);
    expect(error).toMatchObject({ status: 0, code: 'no-answer' });
    expect(error.message).toContain('not certain that this was done');
  });

  it('leaves a request that the page itself cancelled to the page', async () => {
    const controller = new AbortController();
    const reason = new DOMException('Cancelled', 'AbortError');
    send.mockImplementation(() => {
      controller.abort(reason);
      return Promise.reject(reason);
    });
    await expect(adminApi.get('/messages', { signal: controller.signal })).rejects.toBe(reason);
  });

  it('goes to the sign-in page when the session is over, and remembers the way back', async () => {
    send.mockResolvedValue(answer({ error: { code: 'signed-out', message: 'No.' } }, { status: 401 }));
    expect((await failure(adminApi.get('/messages'))).code).toBe('signed-out');
    expect(assign).toHaveBeenCalledExactlyOnceWith(
      '/admin/sign-in?next=%2Fadmin%2Fmessages%3Fstatus%3Dunread',
    );
  });

  it('takes a refused sign-in for what it is and stays on the page', async () => {
    const body = {
      error: { code: 'wrong-sign-in', message: 'The email address or the password is not right.' },
    };
    send.mockResolvedValue(answer(body, { status: 401 }));
    const credentials = { email: 'owner@example.test', password: 'not the password' };
    const error = await failure(authApi.post('/sign-in/email', credentials));
    expect(sent().url).toBe('/api/auth/sign-in/email');
    expect(error).toMatchObject({ status: 401, code: 'wrong-sign-in', message: body.error.message });
    expect(assign).not.toHaveBeenCalled();
  });

  it('keeps the page when it holds unsaved text', async () => {
    const box = document.createElement('div');
    const root = createRoot(box);
    const ended = vi.fn();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    window.addEventListener(SESSION_ENDED_EVENT, ended);
    function Form({ dirty }: { dirty: boolean }) {
      useUnsavedChanges(dirty);
      return null;
    }
    const closing = (): boolean => window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

    expect(hasUnsavedChanges()).toBe(false);
    act(() => root.render(<Form dirty />));
    expect(hasUnsavedChanges()).toBe(true);
    expect(closing()).toBe(false);

    send.mockResolvedValue(answer({}, { status: 401 }));
    await failure(adminApi.put('/content/profile/main', {}));
    expect(ended).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();

    leaveOnPurpose();
    expect(closing()).toBe(true);
    act(() => root.render(<Form dirty={false} />));
    expect(hasUnsavedChanges()).toBe(false);
    act(() => root.unmount());
    window.removeEventListener(SESSION_ENDED_EVENT, ended);
  });
});

describe('describeError', () => {
  it('shows only sentences that were written for the owner', () => {
    expect(
      describeError(new ApiError({ status: 409, code: 'conflict', message: 'Changed elsewhere.' })),
    ).toBe('Changed elsewhere.');
    expect(describeError(new TypeError('x is undefined'))).not.toContain('undefined');
  });
});

describe('return path', () => {
  it.each([
    '/admin',
    '/admin/messages',
    '/admin/content/project/opd-triage',
    '/admin/messages?status=unread&page=2',
  ])('accepts %s', (path) => expect(safeReturnPath(path)).toBe(path));

  it.each([
    'https://example.test/admin',
    '//example.test/admin',
    '/admin//example.test',
    '/admin/../api/auth/sign-out',
    '/admin\\example.test',
    '/administrator',
    '/projects',
    '/admin/messages#x',
    '/admin/sign-in',
    '/admin/sign-in?next=/admin/sign-in',
    'javascript:alert(1)',
    '/admin\n/x',
    '',
    undefined,
    ['/admin/messages', '/admin/stats'],
  ])('falls back to the overview for %j', (path) => expect(safeReturnPath(path)).toBe('/admin'));

  it('leaves the address short when there is nothing to remember', () => {
    expect(signInPath('/admin')).toBe('/admin/sign-in');
    expect(signInPath('/admin/stats')).toBe('/admin/sign-in?next=%2Fadmin%2Fstats');
  });
});

describe('dates', () => {
  it('writes every moment in Indian time', () => {
    expect(formatDateTime('2026-12-26T08:35:00Z')).toBe('26 Dec 2026, 14:05');
    expect(formatDateTime(new Date('2026-09-11T18:30:00Z'))).toBe('12 Sep 2026, 00:00');
    expect(formatDate('2026-12-31T18:29:59Z')).toBe('31 Dec 2026');
    expect(formatDate(Date.UTC(2026, 11, 31, 18, 30))).toBe('1 Jan 2027');
  });

  it('does not invent a date', () => {
    expect(formatDateTime('soon')).toBe('Unknown time');
    expect(formatDate('')).toBe('Unknown date');
  });

  it('counts in words', () => {
    expect(plural(1, 'message')).toBe('1 message');
    expect(plural(0, 'message')).toBe('0 messages');
    expect(plural(2, 'entry', 'entries')).toBe('2 entries');
  });
});
