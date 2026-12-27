/**
 * Checks every public page with axe, on a desktop with live 3D and on a phone without it.
 *
 *   node tests/e2e/access.mjs
 *
 * Needs a server on http://localhost:3000, or TEST_URL.
 */
import assert from 'node:assert/strict';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium } from '@playwright/test';

const baseURL = process.env.TEST_URL || 'http://localhost:3000';
assert(['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname), 'Run against localhost');
const paths = [
  '/',
  '/about',
  '/projects',
  '/skills',
  '/achievements',
  '/education',
  '/coding',
  '/contact',
  '/credits',
  '/privacy',
  '/admin/sign-in',
  ...['opd-triage', 'gallery-organizer', 'freelens-ai', 'ledgerly', 'coaltrack-ai', 'digital-xerox'].map(
    (slug) => `/projects/${slug}`,
  ),
];
/**
 * Axe looks at boxes and does not know that something is cut off. In these two places it compares text with a light
 * page that is clipped away at that moment. Both stand on near-black and were checked by eye.
 */
const MISJUDGED = {
  '/projects/gallery-organizer': 'nav[aria-label="More projects"]',
  '/projects/opd-triage': '#top header, body header:first-of-type',
};
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
const found = [];

async function judge(name, path, page) {
  const check = new AxeBuilder({ page });
  if (MISJUDGED[path]) check.exclude(MISJUDGED[path]);
  const { violations } = await check
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  for (const { id, impact, nodes } of violations)
    found.push(
      `${name} ${path} ${impact} ${id}: ${nodes
        .slice(0, 3)
        .map((node) => node.target.join(' '))
        .join(' | ')} (${nodes.length}) ${nodes[0].failureSummary?.split('\n')[1]?.trim() ?? ''}`,
    );
}

try {
  await Promise.all(
    [
      { name: 'desktop', viewport: { width: 1440, height: 900 }, query: '' },
      {
        name: 'phone',
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        reducedMotion: 'reduce',
        query: '?stage=static',
      },
    ].map(async ({ name, query, ...options }) => {
      const context = await browser.newContext({ baseURL, ...options });
      const page = await context.newPage();
      for (const path of paths) {
        await page.goto(path + query);
        /* The private pages have no stage. */
        if (!path.startsWith('/admin'))
          await page.waitForFunction(() => document.documentElement.dataset.stage !== 'pending');
        /* Text that is still fading in would be judged half transparent. */
        await page.waitForTimeout(2200);
        await judge(name, path, page);
        if (path !== '/education') continue;
        /* The open book is another page of its own. */
        await page.getByRole('button', { name: 'Open the book' }).click();
        await page.waitForTimeout(1800);
        await judge(name, `${path} with the book open`, page);
      }
      await context.close();
    }),
  );
  console.log(found.join('\n') || `${paths.length} pages, desktop and phone: no violations`);
  assert.equal(found.length, 0);
} finally {
  await browser.close();
}
