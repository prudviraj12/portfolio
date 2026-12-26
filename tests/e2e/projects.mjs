/**
 * Plays through the demonstration of every project in Google Chrome, once with a mouse and full motion and once
 * with touch, reduced motion and without live 3D.
 *
 *   node tests/e2e/projects.mjs              all six
 *   node tests/e2e/projects.mjs ledgerly     only the named ones
 *
 * Needs a server on http://localhost:3000, or TEST_URL.
 */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';

const baseURL = process.env.TEST_URL || 'http://localhost:3000';
assert(['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname), 'Run against localhost');
const directory = 'test-results/projects';
await mkdir(directory, { recursive: true });

/** What a visitor does on each page. `act` presses a button by its exact name, by mouse or by touch. */
const STORIES = {
  async 'opd-triage'({ act, demo }) {
    await act('Confirm Level 4');
    await expect(demo).toContainText('Confirmed as suggested.');
  },
  async 'gallery-organizer'({ page, act, button, demo, touch }) {
    await page.locator('[data-placed]').waitFor({ state: 'attached' });
    await act('Sorted');
    const slider = page.getByRole('slider', { name: 'Sort the gallery' });
    await expect(slider).toHaveValue('100');
    await expect(slider).toHaveAttribute('aria-valuetext', 'After: 5 documents apart from 5 memories');
    await act('Send to the archive');
    await expect(demo).toContainText('2 of 10');
    await act('Undo');
    await expect(demo).toContainText('1 of 10');
    if (!touch) {
      await button('Keep as a memory').press('ArrowRight');
      await expect(demo).toContainText('2 of 10');
      await act('Start again');
    }
    const study = [false, true, false, true, false, true, false, true, false, true];
    for (const document of study) await act(document ? 'Send to the archive' : 'Keep as a memory');
    await act('Damage one file');
    await act('Check every file');
    await expect(demo).toContainText('Damaged. Expected');
    await demo.getByRole('button', { name: /^Copy it again/ }).click();
    await expect(demo).toContainText('The archive can be trusted');
    await demo.getByRole('button', { name: 'Bring back Whiteboard' }).click();
    await expect(demo).toContainText('Still among the memories: whiteboard');
  },
  async 'freelens-ai'({ page, act, choose, demo }) {
    const said = (text) => expect(demo).toContainText(text, { timeout: 8000 });
    await act('Tulsi Tea wants a third round of changes. Is that included?');
    await said('Two rounds are included and the third is billed');
    /* A reference leads to its memory, and back. */
    await demo.getByRole('link', { name: 'Source 1: Contract, Tulsi Tea' }).click();
    await expect(page.locator('#memory-contract')).toBeFocused();
    await act('Back to the answer');
    /* What memory does not hold is not made up. */
    await act('Who approves the final designs for Riverline?');
    await said('I am not sure.');
    await act('Tell the agency');
    await act('Who approves the final designs for Riverline?');
    await expect(demo.getByRole('link', { name: 'Source 1: Added by you' })).toBeVisible({ timeout: 8000 });
    /* The other agency never learns of it. */
    await choose('Harbour Copy');
    await said('Nothing in this agency’s memory mentions Riverline.');
    await expect(demo).not.toContainText('Anya');
  },
  async ledgerly({ page, act, choose, demo }) {
    const said = (text) => expect(demo).toContainText(text, { timeout: 8000 });
    /* A receipt that was claimed before is rejected, and finance can only override that with a reason. */
    await choose(/looks familiar/);
    await act('Read the receipt');
    await said('Same invoice number and same file as claim 0031.');
    await act('Submit the claim');
    await act('Reject');
    await act('Override the rejection');
    await said('Refused. This step needs a written reason.');
    await page.getByLabel('Reason for the override').fill('Claim 0031 was withdrawn');
    await act('Override the rejection');
    await act('Record the payment');
    await said('Paid, ₹860');
    await expect(demo.getByRole('row').last()).toContainText('Payment recorded');
    /* The other way round: returned, corrected, approved twice. */
    await choose(/long dinner/);
    await act('Read the receipt');
    await said('over the sample limit');
    await act('Submit the claim');
    await act('Return');
    await page.getByLabel('Note for the reviewer').fill('Six people from the client team');
    await act('Add a note and send it back');
    await act('Approve');
    await said('Finance review');
    await act('Approve');
    await said('Approved');
  },
  async 'coaltrack-ai'({ page, act, choose, demo }) {
    await demo.locator('[data-area=haul][style]').waitFor({ state: 'attached' });
    await act(/Haul road$/);
    const gas = page.getByRole('slider', { name: /^Gas/ });
    await gas.focus();
    await gas.press('End');
    await expect(demo).toContainText('Limit exceeded.');
    await expect(demo).toContainText('Haul road is marked as a zone to avoid.');
    await choose('Safety inspector', demo);
    await expect(demo).toContainText('Crossing recorded.');
    await gas.focus();
    await gas.press('Home');
    await expect(demo).toContainText('No crossing.');
    await expect(demo).toContainText('Haul road is back at');
    await act('Reset the mine');
    await expect(demo).toContainText('No limit was crossed yet.');
    /* What a role may not read is covered, and says so to a screen reader. */
    const record = page.locator('[aria-labelledby=build]');
    await expect(record).toContainText('not shown to this role');
    await choose('Administrator', record);
    await expect(record.locator('[data-open]')).toHaveText(['demo-05']);
  },
  async 'digital-xerox'({ page, act, choose, button, demo, touch }) {
    await choose(/^Lecture notes/);
    await act('One copy more');
    await expect(demo).toContainText('₹36');
    await choose(/^Colour/);
    await expect(demo).toContainText('₹180');
    await choose(/^Black and white/);
    await act('Place the order');
    await expect(demo).toContainText(/XR-\d{8}-[A-Z2-9]{6}/);
    await act('Cancel the order');
    await expect(demo).toContainText('Nothing was printed and nothing is owed.');
    await act('Start a new order');
    await act('Place the order');
    await act('Let the desk raise its rates');
    await expect(demo).toContainText('Your order keeps ₹1');
    if (touch) await act('Start printing');
    /* With motion the desk works by itself. */
    await expect(button('Cancel the order')).toHaveCount(0, { timeout: 12_000 });
    await expect(button('Collect at the counter').or(button('Finish printing'))).toBeVisible();
    if (touch) await act('Finish printing');
    await expect(button('Collect at the counter')).toBeVisible({ timeout: 12_000 });
    await act('Collect at the counter');
    await expect(demo).toContainText('The stub matched the order.');
    await act('The desk is first');
    await expect(page.getByText('it can no longer be cancelled', { exact: false }).last()).toBeVisible();
  },
};
const wanted = process.argv.slice(2);
for (const slug of wanted) assert(slug in STORIES, `No such project: ${slug}`);
const slugs = wanted.length ? wanted : Object.keys(STORIES);

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
const errors = [];

async function play(slug, width, height) {
  const touch = width < 768;
  const page = await browser.newPage({
    baseURL,
    viewport: { width, height },
    hasTouch: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference',
  });
  page.setDefaultTimeout(20_000);
  page.on('pageerror', (error) => errors.push([page.url(), error.message]));
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('Failed to load resource'))
      errors.push([page.url(), message.text().slice(0, 260)]);
  });
  const demo = page.locator('#demo');
  const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
  /** Bring something into view the way a visitor would, and out from under the dock. */
  const reach = async (target) => {
    /* Pinned scenes come to rest on whatever receives focus. */
    await target.focus();
    await target.evaluate((element) => {
      element.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      const { bottom } = element.getBoundingClientRect();
      if (bottom > innerHeight - 110) scrollBy({ top: bottom - innerHeight + 130, behavior: 'instant' });
    });
  };
  const act = async (name) => {
    const target = button(name);
    await reach(target);
    if (touch) await target.tap();
    else await target.click();
  };
  const choose = async (name, area = page) => {
    const option = area.getByRole('radio', { name });
    await reach(option);
    await option.check({ force: true });
  };
  const shot = (id) =>
    page.screenshot({ path: `${directory}/${width}-${id}.jpg`, quality: 82, caret: 'initial' });

  const response = await page.goto(`/projects/${slug}${touch ? '?stage=static' : ''}`, {
    waitUntil: 'domcontentloaded',
  });
  assert.equal(response?.status(), 200);
  await page.waitForFunction(() => document.documentElement.dataset.stage !== 'pending');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('load');
  await page.waitForTimeout(touch ? 400 : 1200);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `${slug} is too wide`);
  await shot(slug);
  await demo.evaluate((element) => element.scrollIntoView());
  await page.waitForTimeout(300);
  await shot(`${slug}-demo`);
  await STORIES[slug]({ page, act, choose, button, demo, touch });
  await shot(`${slug}-after`);
  await page.close();
  console.log(`${slug} at ${width}x${height}: passed`);
}

try {
  /* Mouse and touch run side by side, the projects one after the other. */
  await Promise.all(
    [
      [390, 844],
      [1440, 900],
    ].map(async ([width, height]) => {
      for (const slug of slugs) await play(slug, width, height);
    }),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
