/** Self-contained browser exercise. Uses disposable PGlite, no mail provider, no owner credentials. */
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import sharp from 'sharp';
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';

const baseURL = 'http://127.0.0.1:3011';
const email = 'owner@example.test';
const password = randomBytes(32).toString('hex');
const root = resolve('tests/.tmp');
await mkdir(root, { recursive: true });
const folder = await mkdtemp(join(root, 'browser-admin-'));
const env = {
  ...process.env,
  DATA_DIR: folder,
  DATABASE_URL: '',
  SITE_URL: baseURL,
  OWNER_EMAILS: email,
  BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
  GITHUB_TOKEN: '',
  GITHUB_CLIENT_ID: '',
  ASSISTANT_API_KEY: '',
  SMTP_HOST: '',
  ASSET_STORAGE: 'local',
  NEXT_TELEMETRY_DISABLED: '1',
  NEXT_DIST_DIR: '.next-admin',
  ANALYTICS: 'on',
};
const owner = spawnSync(
  process.execPath,
  ['--conditions=react-server', '--import', 'tsx', 'scripts/owner.ts', 'create', '--stdin'],
  { env, input: password + '\n', windowsHide: true },
);
assert.equal(owner.status, 0, owner.stderr.toString());
const dev = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', '3011'],
  { env, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] },
);
let ready = false;
dev.stdout.on('data', (chunk) => {
  const line = chunk.toString();
  if (line.toLowerCase().includes('ready')) ready = true;
  process.stdout.write(line);
});
let browser, page;
try {
  for (let i = 0; i < 600 && !ready && dev.exitCode === null; i++) await pause(200);
  assert(ready, 'Isolated dev server did not start');
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', headless: true });
  page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('pr:scenes', 'off'));
  const visit = async (path) => {
    const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200, path);
    await page.waitForLoadState('load');
    await page.waitForTimeout(300);
  };
  const click = (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).click();
  const post = (url, data, origin = baseURL) => page.request.post(url, { headers: { Origin: origin }, data });
  const shot = (name) => page.screenshot({ path: 'test-results/admin-' + name + '.png' });
  for (const endpoint of ['messages', 'content', 'preview', 'assets', 'stats'])
    assert.equal((await post('/api/admin/' + endpoint, {})).status(), 401);
  await visit('/admin');
  await page.locator('[name=email]').fill(email);
  await page.locator('[name=password]').fill(password);
  await click('Sign in');
  await page.waitForURL(baseURL + '/admin');
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await shot('overview');
  assert.equal((await post('/api/admin/content', {}, 'https://example.test')).status(), 403);
  console.log('Owner login and denials passed');
  await visit('/admin/content/profile/main');
  const marker = 'Isolated draft verification';
  await page.getByLabel('Greeting').fill(marker);
  await click('Save draft');
  await expect(page.getByText('Unpublished changes')).toBeVisible();
  assert(!(await (await fetch(baseURL)).text()).includes(marker));
  await click('Preview drafts');
  await page.waitForURL(baseURL + '/about');
  await visit('/');
  await expect(page.getByText(marker, { exact: true })).toBeVisible();
  await visit('/admin/content/profile/main');
  await click('Publish');
  await expect(page.getByText('Published', { exact: true })).toBeVisible();
  assert((await (await fetch(baseURL)).text()).includes(marker));
  await click('Exit preview');
  await expect(page.getByRole('button', { name: 'Preview drafts' })).toBeVisible();
  console.log('Draft isolation, preview and publish passed');
  await visit('/admin/assets');
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'wrong.png', mimeType: 'image/png', buffer: Buffer.from('invalid') });
  await page.locator('[name=alt]').fill('Image fixture');
  await click('Upload');
  await expect(page.getByText(/Choose a valid JPEG/)).toBeVisible();
  await page.locator('input[type=file]').setInputFiles({
    name: 'fixture.png',
    mimeType: 'image/png',
    buffer: await sharp({ create: { width: 32, height: 32, channels: 3, background: '#646464' } })
      .png()
      .toBuffer(),
  });
  await click('Upload');
  const file = await page.getByRole('link', { name: /Preview/ }).getAttribute('href');
  assert.equal((await fetch(baseURL + file)).status, 404);
  assert.equal((await page.request.get(file)).status(), 200);
  await visit('/admin/content/event');
  await page.locator('main a[href^="/admin/content/event/"]:not([href$="/_new"])').first().click();
  await click('Add certificate');
  await page.getByLabel('Certificate file').selectOption({ index: 1 });
  await page.getByLabel('Accessible description').fill('Isolated image fixture');
  await click('Save draft');
  await click('Publish');
  await expect(page.getByText('Published', { exact: true })).toBeVisible();
  assert.equal((await fetch(baseURL + file, { method: 'HEAD' })).status, 200);
  const eventPath = new URL(page.url()).pathname;
  await visit('/achievements');
  await expect(page.getByRole('img', { name: 'Isolated image fixture' })).toBeVisible({ timeout: 20000 });
  await click(/View certificate/);
  await click('Zoom in');
  await expect(page.getByRole('dialog').getByText('150%')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /View certificate/ })).toBeFocused();
  await visit(eventPath);
  await click('Unpublish');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Unpublish' }).click();
  await expect(page.getByText('Draft', { exact: true })).toBeVisible();
  assert.equal((await fetch(baseURL + file)).status, 404);
  const drop = () =>
    page.request.delete('/api/admin/assets', {
      headers: { Origin: baseURL },
      data: { id: file.split('/').at(-1) },
    });
  assert.equal((await drop()).status(), 409);
  await click(/^Remove Isolated image fixture/);
  await click('Save draft');
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeEnabled();
  assert.equal((await drop()).status(), 200);
  console.log('Asset validation, access control, publication and withdrawal passed');
  await visit('/admin/stats');
  for (const snapshot of [
    {
      source: 'github',
      data: {
        repositories: 3,
        followers: 2,
        stars: 1,
        languages: { Python: 3 },
        calendar: [{ date: '2026-01-01', count: 1 }],
      },
    },
    { source: 'leetcode', data: { total: 4, easy: 2, medium: 1, hard: 1 } },
  ]) {
    await page.locator('textarea').fill(JSON.stringify(snapshot));
    await click('Import snapshot');
    await click('Import and publish');
    await expect(page.getByText(snapshot.source, { exact: true })).toBeVisible();
  }
  await shot('stats');
  await visit('/contact');
  assert.equal((await post('/api/contact', {})).status(), 422);
  const message = {
    name: 'Test contact',
    email: 'visitor@example.test',
    purpose: 'Verification',
    body: 'This is an isolated inbox message.',
  };
  for (const [name, value] of Object.entries(message)) await page.locator('[name=' + name + ']').fill(value);
  await click(/Send the letter/);
  await expect(page.getByText(/Saved in my inbox/)).toBeVisible();
  assert.equal(
    (await (await post('/api/contact', { ...message, key: crypto.randomUUID(), website: '' })).json())
      .duplicate,
    true,
  );
  await visit('/admin/messages');
  await click('Mark read');
  await expect(page.getByRole('button', { name: 'Mark unread' })).toBeVisible();
  await click('Archive');
  await click('View archive');
  await click('Restore');
  await click('Back to inbox');
  await click('Delete');
  await click('Delete message');
  await expect(page.getByText('Inbox is empty.')).toBeVisible();
  console.log('Stats import, contact submission, duplicate detection and inbox passed');
  await page.setViewportSize({ width: 360, height: 800 });
  for (const path of [
    'project',
    'skill-cluster',
    'event/_new',
    'education/main',
    'availability/main',
    'copy/main',
    'contact/main',
  ]) {
    await visit('/admin/content/' + path);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path);
  }
  await shot('mobile');
  await visit('/admin/content/event/_new');
  await page.getByLabel('Address').fill('demo-event');
  await page.getByLabel('Title', { exact: true }).fill('Editor verification');
  await page.getByLabel('Summary').fill('Disposable test data');
  await click('Save draft');
  await page.waitForURL('**/event/demo-event');
  await click('Delete entry');
  const modal = page.getByRole('alertdialog');
  await modal.locator('input').fill('demo-event');
  await modal.getByRole('button', { name: 'Delete entry' }).click();
  await page.waitForURL('**/content/event');
  await expect(page.getByText('Editor verification')).toHaveCount(0);
  await visit('/admin/analytics');
  assert.deepEqual(errors, []);
  console.log('Admin browser checks passed');
} catch (error) {
  if (page) await page.screenshot({ path: 'test-results/admin-failure.png' }).catch(() => {});
  throw error;
} finally {
  await browser?.close();
  if (dev.exitCode === null) {
    if (process.platform === 'win32')
      spawnSync('taskkill', ['/PID', String(dev.pid), '/T', '/F'], { windowsHide: true });
    else dev.kill('SIGTERM');
  }
  await rm(folder, { recursive: true, force: true, maxRetries: 5 });
}
