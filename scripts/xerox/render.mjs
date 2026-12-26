/**
 * Prints the sample documents of the Digital Xerox project. Every page is drawn here as separate ink plates, then
 * put on paper twice: in cobalt, vermilion and black with a trace of misregistration, and as a photocopy with a
 * real 45 degree halftone.
 *
 *   node scripts/xerox/render.mjs
 *
 * Needs Google Chrome. Lettering uses the site's own typefaces and the fonts in scripts/photos/fonts.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { drawPlates } from './documents.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'public/media/digital-xerox');
const [W, H] = [1200, 1697];
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
page.on('pageerror', (error) => console.error(error.message));
await page.setContent('<!doctype html><title>Plates</title>');
for (const [family, file] of [
  ['Grotesk', 'src/fonts/host-grotesk-latin-wght-normal.woff2'],
  ['Caveat', 'scripts/photos/fonts/Caveat.ttf'],
  ['STIX', 'scripts/photos/fonts/STIXTwoText.ttf'],
]) {
  const data = (await readFile(path.join(root, file))).toString('base64');
  await page.evaluate(
    async ([name, source]) => {
      const face = new FontFace(name, `url(data:font/woff2;base64,${source})`, { weight: '100 900' });
      document.fonts.add(await face.load());
    },
    [family, data],
  );
}
await page.evaluate(`window.drawPlates = ${drawPlates.toString()}`);

/** Darkness of one plate, 0 to 1, for every pixel. */
async function plates(id) {
  const urls = await page.evaluate(([name, w, h]) => window.drawPlates(name, w, h), [id, W, H]);
  const result = {};
  for (const [name, url] of Object.entries(urls)) {
    const raw = await sharp(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'))
      .greyscale()
      .raw()
      .toBuffer();
    result[name] = Float32Array.from(raw, (value) => 1 - value / 255);
  }
  return result;
}

const at = (plate, x, y) => plate[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))];
/** Dots grow with the tone. Solid areas stay solid, so lettering keeps its edges. */
function screen(value, x, y, cell, angle) {
  if (value <= 0.01) return 0;
  if (value >= 0.985) return 1;
  const u = ((x * Math.cos(angle) + y * Math.sin(angle)) / cell) * Math.PI * 2;
  const v = ((-x * Math.sin(angle) + y * Math.cos(angle)) / cell) * Math.PI * 2;
  const threshold = 0.5 - 0.25 * (Math.cos(u) + Math.cos(v));
  return Math.min(1, Math.max(0, (value - threshold) * 5 + 0.5));
}
const speck = (x, y) => {
  const value = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return value - Math.floor(value);
};
const PAPER = [246, 239, 224];
const INKS = { cobalt: [29, 63, 209], vermilion: [242, 84, 45], black: [24, 22, 28] };

async function print(pixels, name) {
  await sharp(pixels, { raw: { width: W, height: H, channels: 3 } })
    .resize(840)
    .webp({ quality: 62, smartSubsample: true })
    .toFile(path.join(out, `${name}.webp`));
}

for (const id of ['record', 'poster', 'notes']) {
  const plate = await plates(id);
  const colour = Buffer.alloc(W * H * 3);
  const copy = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const grain = 1 - 0.022 * speck(x, y);
      /* The plates never line up perfectly. */
      const amounts = {
        cobalt: screen(at(plate.cobalt, x - 3, y + 1), x, y, 9, 0.26),
        vermilion: screen(at(plate.vermilion, x + 2, y - 3), x, y, 9, 1.31),
        black: screen(at(plate.black, x, y), x, y, 9, 0.785),
      };
      for (let c = 0; c < 3; c++) {
        let value = PAPER[c] * grain;
        for (const [ink, amount] of Object.entries(amounts))
          value *= 1 - amount * 0.97 * (1 - INKS[ink][c] / 255);
        colour[i + c] = value;
      }
      const tone =
        1 -
        (1 - 0.84 * at(plate.cobalt, x, y)) *
          (1 - 0.46 * at(plate.vermilion, x, y)) *
          (1 - at(plate.black, x, y));
      /* Toner is a little thin in large dark areas. */
      const toner = screen(tone, x, y, 15, 0.785) * (0.9 + 0.1 * speck(x >> 1, y >> 1));
      for (let c = 0; c < 3; c++)
        copy[i + c] = PAPER[c] * grain * (1 - toner * 0.96 * (1 - INKS.black[c] / 255));
    }
  await print(colour, `${id}-colour`);
  await print(copy, `${id}-mono`);
  console.log(id);
}
await browser.close();

/** The dots behind the opening, for visitors without live 3D. The scene draws the same field itself. */
const dots = [];
const [w, h, cell, turn] = [1600, 1000, 25, 0.35];
for (let row = -60; row < 60; row++)
  for (let column = -60; column < 60; column++) {
    const x = w / 2 + (column * Math.cos(turn) - row * Math.sin(turn)) * cell;
    const y = h / 2 + (column * Math.sin(turn) + row * Math.cos(turn)) * cell;
    if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue;
    const tone = Math.min(1, Math.max(0, (x / w) * 0.62 + (y / h) * 0.75 - 0.42));
    const r = Math.sqrt(tone) * cell * 0.6;
    if (r > 0.8) dots.push(`<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${r.toFixed(1)}"/>`);
  }
await writeFile(
  path.join(out, 'halftone.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" fill="#142a9c">${dots.join('')}</svg>\n`,
);
console.log(`halftone: ${dots.length} dots`);
