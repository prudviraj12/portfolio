/**
 * Renders the still images of the liquid metal: posters for visitors without live 3D, link previews and app icons.
 *
 *   node scripts/posters/render.mjs            everything
 *   node scripts/posters/render.mjs posters    one group: posters, og or icons
 *   node scripts/posters/render.mjs posters heart coin    only these forms
 *
 * Needs Google Chrome. Run it again after changing a form, a light or the metal itself.
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [group, ...only] = process.argv.slice(2);

/** Every form with the light it is usually seen in. Turning forms get their best side. */
const FORMS = {
  idle: { theme: 'home', rotation: [-0.12, 0.62, 0] },
  pr: { theme: 'about' },
  cube: { theme: 'projects' },
  nodes: { theme: 'skills', rotation: [0.1, 0.5, 0] },
  trophy: { theme: 'achievements' },
  book: { theme: 'education' },
  brackets: { theme: 'coding' },
  envelope: { theme: 'contact' },
  heart: { theme: 'opd-triage' },
  phone: { theme: 'gallery-organizer' },
  core: { theme: 'freelens-ai', rotation: [0.2, 0.5, 0] },
  coin: { theme: 'ledgerly' },
  helmet: { theme: 'coaltrack-ai' },
  sheet: { theme: 'digital-xerox' },
  lost: { theme: 'lost' },
};
/** Forms the metal only passes through inside a page. They need a poster, but no page is previewed with them. */
const STEPS = {
  card: { theme: 'about' },
  tome: { theme: 'education' },
  globe: { theme: 'contact' },
  bar: { theme: 'ledgerly', rotation: [0.06, -0.12, 0] },
  page: { theme: 'digital-xerox', rotation: [0.06, -0.2, 0] },
  drop: { theme: 'home' },
};
const unknown = only.filter((shape) => !(shape in FORMS || shape in STEPS));
if (unknown.length) throw new Error(`No such form: ${unknown.join(', ')}`);
const pick = (list) => Object.entries(list).filter(([shape]) => !only.length || only.includes(shape));

const bundle = await build({
  entryPoints: [path.join(root, 'scripts/posters/form.ts')],
  bundle: true,
  write: false,
  format: 'iife',
  target: 'chrome120',
  alias: { '@': path.join(root, 'src') },
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'error',
});

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--force_high_performance_gpu',
    ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
  ],
});
const page = await browser.newPage();
page.on('console', (message) => {
  if (message.type() === 'error') console.error(message.text());
});
page.on('pageerror', (error) => console.error(error.message));
await page.setContent('<!doctype html><title>Posters</title>');
await page.addScriptTag({ content: bundle.outputFiles[0].text });

const draw = async (request) => {
  const url = await page.evaluate((options) => window.drawForm(options), request);
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
};
const out = async (folder) => {
  const directory = path.join(root, 'public', folder);
  await mkdir(directory, { recursive: true });
  return directory;
};
const report = (file, { size, width, height }) =>
  console.log(`${path.relative(root, file)}  ${width}×${height}  ${(size / 1024).toFixed(0)} KB`);

if (!group || group === 'posters') {
  /* The form fills 80% of the picture. `.stage-poster` in globals.css scales it back up by the same factor. */
  const directory = await out('media/metal');
  for (const [shape, options] of pick({ ...FORMS, ...STEPS })) {
    const picture = await draw({ shape, width: 1800, height: 1800, size: 0.8, ...options });
    const file = path.join(directory, `${shape}.webp`);
    report(
      file,
      await sharp(picture)
        .resize(900, 900, { kernel: 'lanczos3' })
        .webp({ quality: 82, alphaQuality: 90, effort: 6 })
        .toFile(file),
    );
  }
}

if (!group || group === 'og') {
  /* Right half of a 1200×630 link preview. PNG, because the preview renderer reads no WebP. */
  const directory = await out('media/og');
  for (const [shape, options] of pick(FORMS)) {
    const picture = await draw({ shape, width: 1260, height: 1260, size: 0.8, ...options });
    const file = path.join(directory, `${shape}.png`);
    report(
      file,
      await sharp(picture)
        .resize(630, 630, { kernel: 'lanczos3' })
        .png({ palette: true, quality: 90, effort: 10 })
        .toFile(file),
    );
  }
}

if (!group || group === 'icons') {
  const directory = await out('icons');
  const background = '#080808';
  /* A maskable icon may lose everything outside the middle 80%, so its monogram is smaller. */
  for (const [name, side, size] of [
    ['icon-192', 192, 0.86],
    ['icon-512', 512, 0.86],
    ['icon-maskable-512', 512, 0.62],
    ['apple-touch-icon', 180, 0.78],
  ]) {
    const picture = await draw({
      theme: 'about',
      shape: 'pr',
      rotation: [0.1, -0.34, 0],
      width: 1536,
      height: 1536,
      size,
      background,
    });
    const file = path.join(directory, `${name}.png`);
    report(
      file,
      await sharp(picture)
        .flatten({ background })
        .resize(side, side, { kernel: 'lanczos3' })
        .png({ compressionLevel: 9 })
        .toFile(file),
    );
  }
}

await browser.close();
