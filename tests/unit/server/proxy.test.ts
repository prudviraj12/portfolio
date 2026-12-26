import { readFileSync } from 'node:fs';
import { unstable_doesMiddlewareMatch as matches } from 'next/experimental/testing/server';
import { NextRequest } from 'next/server';
import { expect, it } from 'vitest';
import { config, proxy } from '@/proxy';

const covers = (url: string, headers = {}) => matches({ config, url, headers, nextConfig: {} });

it('gives every document a policy, also when the browser loads it ahead of time', () => {
  for (const url of ['/', '/projects/opd-triage', '/admin', '/admin/sign-in', '/media-kit', '/apidocs'])
    expect(covers(url), url).toBe(true);
  /* Browsers send this for documents they may show later without asking again. */
  for (const url of ['/', '/admin/sign-in']) expect(covers(url, { purpose: 'prefetch' }), url).toBe(true);
});

it('leaves files alone, and the offline page, whose inline style it would block', () => {
  for (const url of [
    '/sw.js',
    '/media/metal/idle.webp',
    '/icons/icon-192.png',
    '/_next/static/a.js',
    '/robots.txt',
  ])
    expect(covers(url), url).toBe(false);
  expect(readFileSync('public/offline.html', 'utf8')).toContain('<style>');
  expect(proxy(new NextRequest('http://localhost:3000/')).headers.get('content-security-policy')).toMatch(
    /style-src 'self' 'nonce-/,
  );
  expect(covers('/offline.html')).toBe(false);
});
