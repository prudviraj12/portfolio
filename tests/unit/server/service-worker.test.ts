import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { beforeEach, expect, it, vi } from 'vitest';

const ORIGIN = 'http://localhost:3000';
const source = readFileSync('public/sw.js', 'utf8');

interface FetchEvent {
  request: { url: string; method: string; mode: string };
  respondWith: (answer: Promise<Response>) => void;
}

const network = vi.fn<(request: unknown) => Promise<Response>>();
const stored = new Map<string, string>();
let onFetch: (event: FetchEvent) => void;

beforeEach(() => {
  stored.clear();
  const listeners = new Map<string, (event: FetchEvent) => void>();
  const caches = {
    match: async (request: string | { url: string }) => {
      const key = typeof request === 'string' ? request : new URL(request.url).pathname;
      return stored.has(key) ? new Response(stored.get(key)) : undefined;
    },
  };
  const self = {
    addEventListener: (name: string, run: (event: FetchEvent) => void) => listeners.set(name, run),
  };
  runInContext(source, createContext({ self, caches, fetch: network, URL, location: new URL(ORIGIN) }));
  onFetch = listeners.get('fetch') ?? (() => undefined);
});

/** The answer of the worker, or null when it leaves the request to the browser. */
async function ask(path: string, { method = 'GET', mode = 'cors' } = {}): Promise<string | null> {
  let answer: Promise<Response> | null = null;
  onFetch({
    request: { url: new URL(path, ORIGIN).href, method, mode },
    respondWith: (given) => (answer = given),
  });
  return answer === null ? null : (await (answer as Promise<Response>)).text();
}

it('stays out of private, live and foreign requests', async () => {
  for (const path of ['/admin', '/admin/messages', '/admin/sign-in'])
    expect(await ask(path, { mode: 'navigate' }), path).toBeNull();
  for (const path of [
    '/api/contact',
    '/api/assistant',
    '/api/stats',
    '/api/auth/callback/github',
    '/api/assets/a',
  ])
    expect(await ask(path), path).toBeNull();
  expect(await ask('/contact', { method: 'POST', mode: 'navigate' })).toBeNull();
  expect(await ask('/_next/static/a.js')).toBeNull();
  expect(await ask('https://other.example/media/metal/idle.webp')).toBeNull();
  expect(network).not.toHaveBeenCalled();
});

it('shows the offline page only when there is no connection', async () => {
  stored.set('/offline.html', 'offline');
  network.mockResolvedValueOnce(new Response('live'));
  expect(await ask('/contact', { mode: 'navigate' })).toBe('live');
  network.mockRejectedValueOnce(new TypeError('no connection'));
  expect(await ask('/contact', { mode: 'navigate' })).toBe('offline');
});

it('does not keep showing an old picture after the site got a new one', async () => {
  stored.set('/media/metal/idle.webp', 'old');
  network.mockResolvedValueOnce(new Response('new'));
  expect(await ask('/media/metal/idle.webp')).toBe('new');
  network.mockRejectedValueOnce(new TypeError('no connection'));
  expect(await ask('/media/metal/idle.webp')).toBe('old');
});
