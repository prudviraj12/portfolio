import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

// Use the approved seed content. This suite never writes to the database.
const baseURL = process.env.TEST_URL || 'http://localhost:3000';
assert(['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname), 'Run against localhost');
const directory = 'test-results/sections';
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
const errors = [];
try {
  /* One size alone with `npm run e2e:sections -- 360`, so both can run side by side. */
  const only = Number(process.argv[2]) || 0;
  for (const [width, height] of [
    [360, 800],
    [1440, 900],
  ].filter(([size]) => !only || size === only)) {
    const touch = width < 768;
    const page = await browser.newPage({
      baseURL,
      viewport: { width, height },
      hasTouch: touch,
      reducedMotion: touch ? 'reduce' : 'no-preference',
    });
    page.setDefaultTimeout(25000);
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text().slice(0, 260));
    });
    const main = page.locator('main');
    const shot = (id) =>
      page.screenshot({ path: directory + '/' + width + '-' + id + '.jpg', quality: 82, caret: 'initial' });
    const button = (name) => main.getByRole('button', { name, exact: true });
    async function click(locator) {
      await locator.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
      if (touch) await locator.tap();
      else await locator.click();
    }
    async function visit(name) {
      const response = await page.goto('/' + name + (touch ? '?stage=static' : ''), {
        waitUntil: 'domcontentloaded',
      });
      assert.equal(response?.status(), 200);
      await page.waitForFunction(() => document.documentElement.dataset.stage !== 'pending');
      await page.evaluate(() => document.fonts.ready);
      /* A tap before React has taken over the page would be lost. */
      await page.waitForFunction(() =>
        Object.keys(document.querySelector('main') ?? {}).some((key) => key.startsWith('__react')),
      );
      await page.waitForTimeout(touch ? 500 : 1100);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      await shot(name);
    }
    await visit('about');
    await click(button('Flip'));
    await expect(button('Flip')).toHaveAttribute('aria-pressed', 'true');
    await expect(main.getByText('Telugu, Hindi, English')).toBeVisible();
    await page.waitForTimeout(700);
    await shot('reverse');
    await click(button('Kick the ball'));
    await expect(button('Set them up again')).toBeVisible({ timeout: 12_000 });
    await expect(main.getByText(/\d of 5 symbols fell over/)).toBeAttached({ timeout: 12_000 });
    await shot('pitch');
    await click(button('Set them up again'));
    await expect(button('Set them up again')).toHaveCount(0);
    await visit('skills');
    await expect(button(touch ? 'List' : 'Graph')).toHaveAttribute('aria-pressed', 'true');
    if (touch) await click(button('Graph'));
    await expect(main.locator('[data-node]')).toHaveCount(22);
    await button('Python').focus();
    await expect(button('FastAPI')).toHaveAttribute('data-linked', 'true');
    await click(button('React'));
    await expect(main.locator('#skill-detail h2')).toHaveText('React');
    await expect(main.locator('#skill-detail a[href="/projects/ledgerly"]')).toBeVisible();
    await shot('network');
    await click(button('List'));
    await expect(main.locator('h3')).toHaveCount(22);
    await visit('education');
    /* Every page of the book is in the document. Only the open one can be seen, reached and read aloud. */
    const spread = main.locator('[data-open]');
    const readingAt = (title) => expect(spread.locator('article h2')).toHaveText(title);
    await click(button('Open the book'));
    await readingAt('The college');
    await click(button('Next'));
    await click(button('Previous'));
    await readingAt('The college');
    await button('Next').focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    await expect(spread.locator('article a[href="/projects/ledgerly"]')).toBeVisible();
    await page.waitForTimeout(800);
    await shot('subjects');
    if (!touch) {
      /* The sheet itself can be taken by its corner: half a pull falls back, a whole one turns the page. */
      const box = await main.getByRole('region', { name: 'Open book' }).boundingBox();
      const pull = async (to) => {
        await page.mouse.move(box.x + box.width * 0.96, box.y + box.height * 0.8);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * to, box.y + box.height * 0.76, { steps: 14 });
        await page.waitForTimeout(180);
        await page.mouse.up();
        await page.waitForTimeout(900);
      };
      const before = await spread.locator('article h2').textContent();
      await pull(0.86);
      await readingAt(before);
      await pull(0.14);
      await expect(main.getByText('5 of 5', { exact: true })).toBeVisible();
    } else await click(button('Next'));
    await click(button('Close book'));
    await expect(button('Read again')).toBeVisible();
    await expect(button('Read again')).toBeFocused();
    await visit('achievements');
    await page.evaluate(() => window.scrollTo(0, innerHeight * 0.45));
    await page.waitForTimeout(350);
    await shot('dissolve');
    await click(main.getByRole('link', { name: 'HackWithHyderabad 3.0' }));
    await expect(main.locator('#exhibit-hackwithhyderabad-3')).toBeFocused();
    await page.waitForTimeout(1200);
    await shot('exhibition');
    await expect(main.locator('ul [data-event-node="finathon"]')).toHaveCount(1);
    await expect(
      main.locator('ol [data-event-node="zenith-26"] a[href="/projects/opd-triage"]'),
    ).toBeVisible();
    await visit('coding');
    const field = main.getByLabel('Type a command');
    await field.fill('sudo hire prudvi');
    await field.press('Enter');
    await expect(main.getByRole('log')).toContainText('Permission granted');
    await field.fill('rm -rf /');
    await field.press('Enter');
    await expect(main.getByRole('log')).toContainText('not on the list');
    await click(button('clear'));
    await expect(main.getByRole('log')).toHaveText('');
    /* The numbers depend on GitHub. Without them the page says so, with them every day can be reached. */
    const today = main.getByRole('gridcell').last();
    if (await today.count()) {
      await today.focus();
      await today.press('ArrowLeft');
      await expect(main.locator('[role=gridcell][aria-selected=true]')).toHaveCount(1);
      await expect(today).toHaveAttribute('aria-selected', 'false');
    } else await expect(main).toContainText('GitHub does not answer right now');
    await visit('contact');
    await expect(main.getByText(/It is \d\d:\d\d:\d\d in Hyderabad/)).toBeVisible();
    await expect(main.getByRole('link', { name: 'prudvirajreddy98@gmail.com' })).toHaveAttribute(
      'href',
      'mailto:prudvirajreddy98@gmail.com',
    );
    console.log('Section interactions passed', width, height);
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
