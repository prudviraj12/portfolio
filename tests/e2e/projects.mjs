import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
const baseURL = process.env.TEST_URL || 'http://localhost:3000';
assert(['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname), 'Run against localhost');
const directory = 'test-results/projects';
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
const errors = [];
try {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ]) {
    const touch = width < 768;
    const page = await browser.newPage({
      baseURL,
      viewport: { width, height },
      hasTouch: touch,
      reducedMotion: touch ? 'reduce' : 'no-preference',
    });
    page.setDefaultTimeout(30000);
    page.on('pageerror', (error) => errors.push([page.url(), error.message]));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('Failed to load resource'))
        errors.push([page.url(), msg.text().slice(0, 260)]);
    });
    const demo = page.locator('#demo');
    const button = (name) => page.getByRole('button', { name, exact: true });
    async function act(name) {
      const target = button(name);
      await target.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      if (touch) await target.tap();
      else await target.click();
    }
    const shot = (id) => page.screenshot({ path: directory + '/' + width + '-' + id + '.jpg', quality: 82 });
    async function visit(slug) {
      const response = await page.goto('/projects/' + slug + (touch ? '?stage=static' : ''), {
        waitUntil: 'domcontentloaded',
      });
      assert.equal(response?.status(), 200);
      await page.waitForFunction(() => document.documentElement.dataset.stage !== 'pending');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(touch ? 500 : 1500);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      await shot(slug);
      if (!touch) {
        for (const progress of [0.44, 0.86]) {
          await page.evaluate((t) => window.scrollTo(0, window.innerHeight * t), progress);
          await page.waitForTimeout(620);
          await shot(slug + '-' + progress);
        }
      }
      await demo.evaluate((el) => el.scrollIntoView());
      await shot(slug + '-demo');
      console.log('Testing', width, slug);
    }
    await visit('opd-triage');
    await act('Confirm Level 4');
    await expect(demo).toContainText('Confirmed as suggested.');
    await visit('gallery-organizer');
    await act('After');
    await expect(page.getByRole('slider', { name: 'Compare before and after' })).toHaveValue('100');
    await act('Archive →');
    await act('Check Lake at sunset');
    await expect(demo).toContainText('All archived pictures checked.');
    await act('Restore Lake at sunset');
    await expect(demo).toContainText('Archive · 0');
    await act('Undo');
    await expect(demo).toContainText('Archive · 1');
    await act('Reset');
    if (touch) {
      for (let i = 0; i < 10; i++) await act('Archive →');
      await expect(demo).toContainText('All ten sorted');
    } else {
      await button('← Keep').press('ArrowLeft');
      await expect(demo).toContainText('2 / 10');
    }
    await visit('freelens-ai');
    await act('Who signs it off?');
    await act('Retain fact · The editor signs off.');
    await act('Ask again');
    await expect(demo.getByRole('link', { name: '[03] Approval' })).toHaveAttribute('href', '#source-2');
    await act('Ink agency');
    await expect(demo).toContainText('No reviewer is recorded');
    await expect(demo).not.toContainText('The editor signs off.');
    await visit('ledgerly');
    await act('Duplicate');
    await act('Scan receipt');
    await expect(demo).toContainText('already claimed');
    await act('Manager reject');
    await expect(button('Override rejection')).toBeDisabled();
    await page.getByLabel('Finance override reason').fill('Adjusted sample');
    await act('Override rejection');
    await act('Record payment');
    await expect(demo).toContainText('Payment recorded');
    await visit('coaltrack-ai');
    await act('Haul road');
    await act('◆ Critical');
    await page.getByRole('combobox', { name: 'View as' }).selectOption('3');
    await expect(demo).toContainText('Limit exceeded');
    await expect(demo).toContainText('inspection log');
    await act('● Low');
    await expect(demo).toContainText('Within limit');
    await visit('digital-xerox');
    await act('Wave · 8 pp');
    await act('Add a copy');
    await act('Black and white');
    await expect(demo).toContainText('₹16');
    await act('Place order');
    await act('Cancel order');
    await expect(demo).toContainText('Cancelled');
    await act('Place order');
    await act('Start printing');
    await expect(button('Cancel order')).toHaveCount(0);
    await act('Finish printing');
    await act('Collect token');
    await expect(demo).toContainText('Collected');
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log('Six project simulations passed with touch and mouse.');
} finally {
  await browser.close();
}
