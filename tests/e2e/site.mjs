import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
const baseURL = process.env.TEST_URL || 'http://localhost:3000';
if (!['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname)) throw Error('Run against localhost');
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome',
  headless: true,
});
const errors = [];
const report = { browser: browser.version(), errors, checks: [], perf: {} };
const dir = 'test-results/site';
await mkdir(dir, { recursive: true });
async function open(options = {}) {
  const page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 900 }, ...options });
  page.on('pageerror', (e) => errors.push([page.url(), e.message]));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource'))
      errors.push([page.url(), m.text().slice(0, 300)]);
  });
  page.setDefaultTimeout(18000);
  return page;
}
/* The default hides the text cursor by editing every field, which React then reports as a mismatch. */
const shot = (page, id) => page.screenshot({ path: dir + '/' + id + '.jpg', quality: 78, caret: 'initial' });
const slugs = ['opd-triage', 'gallery-organizer', 'freelens-ai', 'ledgerly', 'coaltrack-ai', 'digital-xerox'];
const paths = [
  '/',
  '/projects',
  '/about',
  '/skills',
  '/education',
  '/achievements',
  '/coding',
  '/contact',
  '/privacy',
  '/credits',
  ...slugs.map((k) => '/projects/' + k),
];
async function matrix() {
  for (const [width, height] of [
    [360, 800],
    [390, 844],
    [768, 1024],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
  ]) {
    const page = await open({ viewport: { width, height }, hasTouch: width < 800, reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      localStorage.setItem('pr:scenes', 'off');
    });
    for (const path of paths) {
      const result = await page.goto(path, { waitUntil: 'domcontentloaded' });
      assert.equal(result.status(), 200, path);
      await page.locator('main h1').first().waitFor({ state: 'attached' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(160);
      const [overflow, title] = await page.evaluate(() => [
        document.documentElement.scrollWidth - innerWidth,
        document.title,
      ]);
      if (overflow > 1 || !title) errors.push([width, path, overflow, title]);
      report.checks.push([width, path, title]);
      await shot(page, width + '-' + (path.slice(1).replaceAll('/', '-') || 'home'));
    }
    console.log('Route sweep', width);
    if (width === 390) {
      await page.goto('/');
      await page.getByText('Explore projects', { exact: true }).tap();
      await page.waitForURL('**/projects');
      await page.locator('[data-menu-button]').tap();
      await page.locator('dialog[open] a[href="/about"]').tap();
      await page.waitForURL('**/about');
    }
    await page.close();
  }
}
async function journey() {
  const page = await open();
  await page.addInitScript(() => {
    window.measure = { cls: 0, lcp: 0, frames: [] };
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (!e.hadRecentInput) window.measure.cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => (window.measure.lcp = l.getEntries().at(-1).startTime)).observe({
      type: 'largest-contentful-paint',
      buffered: true,
    });
  });
  await page.goto('/');
  await page.waitForFunction(() => document.documentElement.dataset.stage !== 'pending');
  await shot(page, 'intro');
  await page.waitForTimeout(2700);
  await shot(page, 'home');
  report.perf = await page.evaluate(async () => {
    const canvas = document.querySelector('canvas');
    canvas?.setAttribute('data-sample', '');
    const start = performance.now(),
      frames = [];
    await new Promise((done) => {
      function tick(t) {
        frames.push(t);
        if (t - start < 2000) requestAnimationFrame(tick);
        else done();
      }
      requestAnimationFrame(tick);
    });
    const intervals = frames
      .slice(1)
      .map((v, i) => v - frames[i])
      .sort((a, b) => a - b);
    const context = document.querySelector('canvas')?.getContext('webgl2');
    const debug = context?.getExtension('WEBGL_debug_renderer_info');
    canvas?.removeAttribute('data-sample');
    const stamps = performance.getEntriesByName('pr:frame').map((e) => e.startTime);
    const gaps = stamps
      .slice(1)
      .map((v, i) => v - stamps[i])
      .sort((a, b) => a - b);
    return {
      ...window.measure,
      renderFPS: (stamps.length * 1000) / (performance.now() - start),
      renderMedian: gaps[Math.floor(gaps.length / 2)],
      render95: gaps[Math.floor(gaps.length * 0.95)],
      renderMax: gaps.at(-1),
      stage: document.documentElement.dataset.stage,
      gpu: debug ? context.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
      medianRAF: intervals[Math.floor(intervals.length / 2)],
      p95RAF: intervals[Math.floor(intervals.length * 0.95)],
      maxRAF: intervals.at(-1),
    };
  });
  console.log('Home', report.perf);
  assert(report.perf.cls < 0.1, `Layout shift ${report.perf.cls}`);
  const audio = page.getByRole('button', { name: 'Sound', exact: true });
  await expect(audio).toHaveAttribute('aria-pressed', 'false');
  await audio.click();
  await expect(audio).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(700);
  await audio.click();
  const explore = page.getByText('Explore projects', { exact: true });
  await explore.hover();
  await page.waitForTimeout(650);
  await shot(page, 'hover');
  await explore.click();
  await page.waitForURL('**/projects');
  await page.waitForTimeout(1300);
  await shot(page, 'cube');
  await page.locator('main a[href="/projects/opd-triage"]:visible').first().click();
  await page.waitForURL('**/opd-triage');
  await page.waitForTimeout(1000);
  await page.goBack();
  await page.waitForURL('**/projects');
  await page.goForward();
  await page.waitForURL('**/opd-triage');
  const cdp = await page.context().newCDPSession(page);
  report.heaps = [];
  for (let cycle = 0; cycle < 2; cycle++) {
    for (const slug of slugs.slice(1).concat(slugs[0])) {
      await page
        .locator('main a[href="/projects/' + slug + '"]:visible')
        .first()
        .click();
      await page.waitForURL('**/' + slug);
      await page.waitForTimeout(850);
      if (!cycle) await shot(page, 'live-' + slug);
    }
    await cdp.send('HeapProfiler.collectGarbage');
    report.heaps.push(await cdp.send('Runtime.getHeapUsage'));
  }
  console.log('History and repeated project switches', report.heaps);
  await page.goto('/');
  await page.waitForTimeout(1800);
  await page.evaluate(() => {
    document.querySelector('[data-dock] a[href="/about"]').click();
    document.querySelector('[data-dock] a[href="/contact"]').click();
  });
  await page.waitForURL('**/contact');
  await page.goBack();
  await page.waitForURL('**/');
  await page.waitForTimeout(900);
  await page.keyboard.type('metal');
  await page.getByRole('button', { name: 'heart', exact: true }).click();
  await page.waitForTimeout(800);
  await shot(page, 'play');
  await page.keyboard.press('Escape');
  for (const k of [
    'ArrowUp',
    'ArrowUp',
    'ArrowDown',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'ArrowLeft',
    'ArrowRight',
    'b',
    'a',
  ])
    await page.keyboard.press(k);
  await page.getByRole('button', { name: 'Kick', exact: true }).click();
  await page.getByText(/^[01] of 1\./).waitFor();
  await shot(page, 'football');
  await page.keyboard.press('Escape');
  await page.keyboard.type('render');
  await page.getByText(/frames\/s/).waitFor();
  await page.locator('[data-menu-button]').click();
  await page
    .getByText(/Ask about Prudvi/)
    .first()
    .click();
  await page.locator('dialog[open]').getByText('Python', { exact: true }).click();
  await page.getByText('Local matches').waitFor();
  await shot(page, 'assistant');
  await page.keyboard.press('Escape');
  await page.goto('/contact');
  await page.waitForTimeout(1800);
  await shot(page, 'envelope');
  await page.locator('#write').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1800);
  await shot(page, 'earth');
  await page.getByLabel('Rotate east').click();
  await page.route('**/api/stats', (r) =>
    r.fulfill({
      json: {
        github: {
          data: {
            calendar: Array.from({ length: 365 }, (_, i) => ({
              date: new Date(Date.UTC(2025, 0, i + 1)).toISOString().slice(0, 10),
              count: (i * 31) % 13,
            })),
            stars: 0,
            repositories: 1,
            followers: 0,
            languages: {},
          },
          updated: '2025-12-31T00:00:00Z',
          origin: 'import',
        },
        leetcode: null,
      },
    }),
  );
  await page.goto('/coding');
  await page.waitForTimeout(1800);
  await page.locator('[data-stage-marker=city]').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(800);
  await shot(page, 'fixture-city');
  /* Choose a building by its square, turn the town, and read the day. */
  await page.getByRole('gridcell').last().click();
  await expect(page.getByText('Wednesday, 31 December 2025').first()).toBeVisible();
  await page.getByRole('button', { name: 'Turn right' }).click();
  await page.waitForTimeout(500);
  await shot(page, 'fixture-city-turned');
  await page.goto('/does-not-exist');
  await page.getByText('This page melted.').waitFor();
  const previews = [];
  for (const path of ['/', '/projects/ledgerly']) {
    await page.goto(path);
    previews.push(
      new URL(await page.locator('meta[property="og:image"]').first().getAttribute('content')).pathname,
    );
  }
  for (const url of [
    '/manifest.webmanifest',
    '/sitemap.xml',
    '/robots.txt',
    '/icons/icon-192.png',
    '/favicon.ico',
    ...previews,
  ]) {
    const response = await page.request.get(url);
    console.log(url, response.status(), response.headers()['content-type']);
    if (response.status() !== 200) errors.push([url, response.status()]);
  }
  /* The service worker belongs to production builds only. */
  const installed = await page.request.get('/').then((response) => response.text());
  if (installed.includes('_next/static/chunks/src_') || installed.includes('hmr-client')) {
    console.log('Development server: offline mode was not tested');
    await page.close();
    return;
  }
  await page.goto('/');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.context().setOffline(true);
  await page.goto('/skills');
  await page
    .getByText(/offline/i)
    .first()
    .waitFor();
  await shot(page, 'offline');
  await page.context().setOffline(false);
  await page.close();
}
async function slow() {
  const page = await open({ viewport: { width: 360, height: 800 } });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : original.call(this, type, ...args);
    };
  });
  await page.route('**/*.js*', async (r) => {
    await new Promise((done) => setTimeout(done, 500));
    await r.continue();
  });
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.getByText('Explore projects', { exact: true })).toBeInViewport();
  await page.waitForFunction(() => document.documentElement.dataset.stage === 'static');
  await page.close();
}
try {
  if (process.argv.includes('--matrix')) await matrix();
  else {
    await slow();
    await journey();
  }
  assert.deepEqual(errors, []);
} finally {
  await writeFile(
    dir + (process.argv.includes('--matrix') ? '/matrix.json' : '/report.json'),
    JSON.stringify(report, null, 2),
  );
  await browser.close();
}
