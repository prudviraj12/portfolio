import { notFound } from 'next/navigation';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  AppError,
  assertSameOrigin,
  clientKey,
  isSharedKey,
  json,
  problem,
  publicRoute,
  readJson,
} from '@/server/http';
import { apiRequest, routeContext, TEST_ORIGIN } from '../../helpers/http';

const schema = z.object({
  name: z.string().min(1, 'Enter a name.'),
  tags: z.array(z.string().max(3)).default([]),
});

const post = (body: unknown, headers: Record<string, string | null> = {}) =>
  apiRequest('/api/anything', { method: 'POST', body, headers });

describe('answers', () => {
  it('are not cached unless the caller says so', async () => {
    const answer = json({ a: 1 });
    expect(answer.headers.get('cache-control')).toBe('private, no-store');
    expect(await answer.json()).toEqual({ a: 1 });
    const cached = json({}, { status: 201, headers: { 'Cache-Control': 'public, max-age=60' } });
    expect(cached.status).toBe(201);
    expect(cached.headers.get('cache-control')).toBe('public, max-age=60');
  });

  it('describe errors in one format', async () => {
    expect(await problem(404, 'not-found', 'Nothing here.').json()).toEqual({
      error: { code: 'not-found', message: 'Nothing here.' },
    });
    const withFields = problem(422, 'invalid', 'Check this.', { name: 'Enter a name.' });
    expect(withFields.status).toBe(422);
    expect(await withFields.json()).toEqual({
      error: { code: 'invalid', message: 'Check this.', fields: { name: 'Enter a name.' } },
    });
  });
});

describe('readJson', () => {
  it('returns the validated value', async () => {
    expect(await readJson(post({ name: 'A', extra: 1 }), schema)).toEqual({ name: 'A', tags: [] });
  });

  it('names wrong fields by their path', async () => {
    await expect(readJson(post({ name: '', tags: ['ok', 'too long'] }), schema)).rejects.toMatchObject({
      status: 422,
      code: 'invalid',
      fields: { name: 'Enter a name.', 'tags.1': expect.any(String) as string },
    });
    await expect(readJson(post('[]'), schema)).rejects.toMatchObject({
      status: 422,
      fields: { form: expect.any(String) as string },
    });
  });

  it.each([
    ['another content type', post('{}', { 'content-type': 'text/plain' }), 415, 'unsupported-type'],
    ['no content type', post('{}', { 'content-type': null }), 415, 'unsupported-type'],
    ['broken JSON', post('{"name": '), 400, 'malformed'],
    ['an empty body', post(''), 400, 'malformed'],
  ])('refuses %s', async (_name, request, status, code) => {
    await expect(readJson(request, schema)).rejects.toMatchObject({ status, code });
  });

  it('refuses bytes that are not text', async () => {
    const request = new Request(TEST_ORIGIN, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: new Uint8Array([0x22, 0xff, 0xfe, 0x22]),
    });
    await expect(readJson(request, schema)).rejects.toMatchObject({ status: 400, code: 'malformed' });
  });

  it('refuses a declared size over the limit without reading', async () => {
    const request = post({ name: 'A' }, { 'content-length': '5000000' });
    await expect(readJson(request, schema, 1_000)).rejects.toMatchObject({ status: 413, code: 'too-large' });
    expect(request.bodyUsed).toBe(false);
  });

  it('stops reading at the limit when the size is not declared', async () => {
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1_000;
        controller.enqueue(new Uint8Array(1_000).fill(0x20));
      },
    });
    const request = new Request(TEST_ORIGIN, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: endless,
      duplex: 'half',
    } as RequestInit);
    await expect(readJson(request, schema, 10_000)).rejects.toMatchObject({ status: 413 });
    expect(sent).toBeLessThan(20_000);
  });
});

describe('assertSameOrigin', () => {
  const allows = (headers: Record<string, string | null>) => {
    try {
      assertSameOrigin(post({}, headers));
      return true;
    } catch (error) {
      expect(error).toMatchObject({ status: 403, code: 'cross-site' });
      return false;
    }
  };

  it.each([
    ['a page of this site', {}, true],
    ['this site in a browser without fetch metadata', { 'sec-fetch-site': null }, true],
    ['this site without an Origin header', { origin: null }, true],
    ['another site', { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }, false],
    ['another site in an older browser', { origin: 'https://evil.example', 'sec-fetch-site': null }, false],
    ['a subdomain', { 'sec-fetch-site': 'same-site' }, false],
    ['an address typed by hand', { origin: null, 'sec-fetch-site': 'none' }, false],
    ['a sandboxed frame', { origin: 'null', 'sec-fetch-site': null }, false],
    ['a program that sends neither header', { origin: null, 'sec-fetch-site': null }, false],
  ])('%s: %o', (_name, headers, expected) => {
    expect(allows(headers)).toBe(expected);
  });

  it('accepts SITE_URL behind a proxy that changes the host', () => {
    vi.stubEnv('SITE_URL', 'https://portfolio.example.test/');
    expect(allows({ origin: 'https://portfolio.example.test', host: 'internal:3000' })).toBe(true);
    expect(allows({ origin: 'https://other.example.test', host: 'internal:3000' })).toBe(false);
  });
});

describe('clientKey', () => {
  const from = (address: string) => apiRequest('/', { headers: { 'x-forwarded-for': address } });

  it('shares one key while addresses cannot be trusted', () => {
    const key = clientKey(from('203.0.113.7'), 'contact');
    expect(key).toBe('contact:shared');
    expect(isSharedKey(key)).toBe(true);
  });

  describe('behind a trusted proxy', () => {
    beforeEach(() => vi.stubEnv('TRUST_PROXY', 'on'));
    afterEach(() => vi.useRealTimers());

    it('separates visitors and scopes without containing the address', () => {
      const key = clientKey(from('203.0.113.7'), 'contact');
      expect(key).not.toContain('203.0.113.7');
      expect(isSharedKey(key)).toBe(false);
      expect(clientKey(from('203.0.113.7'), 'contact')).toBe(key);
      expect(clientKey(from('203.0.113.8'), 'contact')).not.toBe(key);
      expect(clientKey(from('203.0.113.7'), 'sign-in').split(':')[1]).not.toBe(key.split(':')[1]);
    });

    it('ignores what the visitor wrote in front of the address the proxy added', () => {
      const key = clientKey(from('203.0.113.7'), 'contact');
      expect(clientKey(from('198.51.100.1, 203.0.113.7'), 'contact')).toBe(key);
    });

    it('treats one IPv6 network as one visitor', () => {
      const key = clientKey(from('2001:db8:1:2:aaaa::1'), 'contact');
      expect(clientKey(from('2001:0db8:0001:0002:bbbb:cccc:dddd:eeee'), 'contact')).toBe(key);
      expect(clientKey(from('2001:db8:1:3::1'), 'contact')).not.toBe(key);
    });

    it('shares one key when the proxy sent something else', () => {
      expect(isSharedKey(clientKey(from('unknown'), 'contact'))).toBe(true);
      expect(isSharedKey(clientKey(apiRequest('/'), 'contact'))).toBe(true);
    });

    it('changes every day', () => {
      vi.useFakeTimers({ now: new Date('2026-12-26T23:59:00Z') });
      const today = clientKey(from('203.0.113.7'), 'contact');
      vi.setSystemTime(new Date('2026-12-27T00:01:00Z'));
      expect(clientKey(from('203.0.113.7'), 'contact')).not.toBe(today);
    });
  });
});

describe('publicRoute', () => {
  const call = (handler: Parameters<typeof publicRoute>[0]) =>
    publicRoute(handler)(apiRequest('/api/anything?secret=1'), routeContext({ id: 'a' }));

  it('passes the request and its parameters on', async () => {
    const answer = await call(({ request, params }) => json({ path: request.nextUrl.pathname, params }));
    expect(await answer.json()).toEqual({ path: '/api/anything', params: { id: 'a' } });
    expect(answer.headers.get('cache-control')).toBe('private, no-store');
  });

  it('turns typed errors into answers, with their headers', async () => {
    const answer = await call(() => {
      throw new AppError(429, 'too-many', 'Wait a minute.', { headers: { 'Retry-After': '60' } });
    });
    expect(answer.status).toBe(429);
    expect(answer.headers.get('retry-after')).toBe('60');
    expect(await answer.json()).toEqual({ error: { code: 'too-many', message: 'Wait a minute.' } });
  });

  it('says nothing about an unexpected error, in the answer or its text in the log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const answer = await call(() => {
      throw new TypeError('person@example.test broke this');
    });
    const text = await answer.text();
    expect(answer.status).toBe(500);
    expect(JSON.parse(text)).toMatchObject({ error: { code: 'server-error' } });
    expect(text).not.toMatch(/person@|TypeError|at /);
    const logged = log.mock.calls.flat().join(' ');
    expect(logged).toContain('GET /api/anything failed: TypeError');
    expect(logged).toContain('http.test.ts');
    expect(logged).not.toMatch(/person@|secret=1/);
    log.mockRestore();
  });

  it('answers 503 when the database connection is gone', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const answer = await call(() => {
      throw new Error('query failed', { cause: Object.assign(new Error('gone'), { code: 'ECONNREFUSED' }) });
    });
    expect(answer.status).toBe(503);
    expect(await answer.json()).toMatchObject({ error: { code: 'storage-unavailable' } });
    log.mockRestore();
  });

  it('leaves Next.js its own control flow', async () => {
    await expect(call(() => notFound())).rejects.toMatchObject({
      digest: expect.stringContaining('404') as string,
    });
  });

  it('copes with answers whose headers cannot be changed', async () => {
    const answer = await call(() => Response.redirect(`${TEST_ORIGIN}/elsewhere`, 303));
    expect(answer.status).toBe(303);
    expect(answer.headers.get('location')).toBe(`${TEST_ORIGIN}/elsewhere`);
    expect(answer.headers.get('cache-control')).toBe('private, no-store');
  });
});
