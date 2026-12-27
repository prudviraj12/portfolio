/**
 * Endurance: does the site get slower, heavier or dimmer the longer somebody stays?
 *
 * Everything is counted from outside the application, by wrapping browser functions before any script runs. The same
 * file therefore measures any build, also an older one, and the numbers can be compared.
 *
 *   node tests/e2e/endurance.mjs --label after --rounds 3 --out test-results/endurance
 *   TEST_URL=http://localhost:3011 node tests/e2e/endurance.mjs --label before
 *   GPU=high ... asks Chrome for the dedicated graphics card
 */
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';

const baseURL = process.env.TEST_URL || 'http://localhost:3000';
if (!['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname)) throw Error('Run against localhost');
const option = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? fallback : process.argv[at + 1];
};
const label = option('label', 'run');
const rounds = Number(option('rounds', 3));
const out = option('out', 'test-results/endurance');

const ROUTES = [
  '/projects',
  '/projects/opd-triage',
  '/projects/gallery-organizer',
  '/projects/freelens-ai',
  '/projects/ledgerly',
  '/projects/coaltrack-ai',
  '/projects/digital-xerox',
  '/about',
  '/skills',
  '/education',
  '/coding',
  '/achievements',
  '/contact',
  '/',
];

function instrument() {
  localStorage.setItem('pr:intro', 'seen');
  const live = {};
  const made = {};
  const bytes = new Map();
  let gpuBytes = 0;
  const count = (kind, by) => {
    live[kind] = (live[kind] ?? 0) + by;
    if (by > 0) made[kind] = (made[kind] ?? 0) + by;
  };
  const probe = { live, made, draws: 0, frames: 0, raf: 0, bytes: () => gpuBytes, contexts: 0 };
  window.__probe = probe;

  const gl = WebGL2RenderingContext.prototype;
  for (const kind of [
    'Texture',
    'Buffer',
    'Program',
    'Shader',
    'Framebuffer',
    'Renderbuffer',
    'VertexArray',
  ]) {
    const create = gl[`create${kind}`];
    const remove = gl[`delete${kind}`];
    gl[`create${kind}`] = function (...args) {
      count(kind, 1);
      return create.apply(this, args);
    };
    gl[`delete${kind}`] = function (object) {
      if (object) count(kind, -1);
      if (bytes.has(object)) {
        gpuBytes -= bytes.get(object);
        bytes.delete(object);
      }
      return remove.call(this, object);
    };
  }
  const bound = new Map();
  const bind = gl.bindTexture;
  gl.bindTexture = function (target, texture) {
    bound.set(target, texture);
    return bind.call(this, target, texture);
  };
  const size = { 0x8229: 1, 0x822d: 2, 0x8058: 4, 0x8c43: 4, 0x881a: 8, 0x8814: 16, 0x8816: 4, 0x822e: 4 };
  const note = (target, internal, pixels) => {
    const texture = bound.get(target >= 0x8515 && target <= 0x851a ? 0x8513 : target);
    if (!texture) return;
    const next = pixels * (size[internal] ?? 4);
    gpuBytes += next - (bytes.get(texture) ?? 0);
    bytes.set(texture, next);
  };
  const s2 = gl.texStorage2D;
  gl.texStorage2D = function (t, levels, internal, w, h) {
    note(t, internal, w * h * (levels > 1 ? 4 / 3 : 1));
    return s2.apply(this, arguments);
  };
  const s3 = gl.texStorage3D;
  gl.texStorage3D = function (t, levels, internal, w, h, d) {
    note(t, internal, w * h * d);
    return s3.apply(this, arguments);
  };
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    const draw = gl[name];
    gl[name] = function (...args) {
      probe.draws++;
      return draw.apply(this, args);
    };
  }
  const context = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (...args) {
    if (!this.__counted) {
      this.__counted = true;
      probe.contexts++;
    }
    return context.apply(this, args);
  };

  /* Global listeners, observers and timers that are still alive. */
  const targets = [window, document];
  const add = EventTarget.prototype.addEventListener;
  const removeListener = EventTarget.prototype.removeEventListener;
  const seen = new Map();
  const keyOf = (target, type, options) =>
    `${target === window ? 'window' : 'document'}:${type}:${typeof options === 'object' ? Boolean(options?.capture) : Boolean(options)}`;
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    if (targets.includes(this) && listener) {
      const key = keyOf(this, type, options);
      if (!seen.has(key)) seen.set(key, new Set());
      const set = seen.get(key);
      if (!(typeof options === 'object' && options?.once)) set.add(listener);
      options?.signal?.addEventListener?.('abort', () => set.delete(listener));
    }
    return add.call(this, type, listener, options);
  };
  EventTarget.prototype.removeEventListener = function (type, listener, options) {
    if (targets.includes(this)) seen.get(keyOf(this, type, options))?.delete(listener);
    return removeListener.call(this, type, listener, options);
  };
  probe.listeners = () => [...seen.values()].reduce((sum, set) => sum + set.size, 0);
  probe.listenersBy = () =>
    Object.fromEntries([...seen].map(([key, set]) => [key, set.size]).filter(([, n]) => n > 1));
  const timers = new Set();
  const { setInterval: every, clearInterval: stop } = window;
  window.setInterval = (...args) => {
    const id = every(...args);
    timers.add(id);
    return id;
  };
  window.clearInterval = (id) => {
    timers.delete(id);
    stop(id);
  };
  probe.timers = () => timers.size;
  for (const name of ['ResizeObserver', 'IntersectionObserver', 'MutationObserver']) {
    const Base = window[name];
    window[name] = class extends Base {
      constructor(...args) {
        super(...args);
        count(name, 1);
      }
      disconnect() {
        if (!this.__gone) {
          this.__gone = true;
          count(name, -1);
        }
        super.disconnect();
      }
    };
  }
  const raf = window.requestAnimationFrame.bind(window);
  probe.pure = raf;
  window.requestAnimationFrame = (callback) => {
    probe.raf++;
    return raf(callback);
  };
}

const args = process.env.GPU === 'high' ? ['--force_high_performance_gpu'] : [];
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', args });
const root = await browser.newBrowserCDPSession();
const contextOf = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
const page = await contextOf.newPage();
const cdp = await contextOf.newCDPSession(page);
const problems = [];
page.on('pageerror', (error) => problems.push(`${page.url()} ${error.message}`));
page.on('console', (message) => {
  if (message.type() === 'error' && !message.text().includes('Failed to load resource'))
    problems.push(`${page.url()} ${message.text().slice(0, 200)}`);
});
await cdp.send('Performance.enable');
await page.addInitScript(instrument);
await page.goto('/', { waitUntil: 'load' });
await page.waitForFunction(() => document.documentElement.dataset.stage === 'webgl', null, {
  timeout: 30000,
});
await page.waitForTimeout(3500);

const processes = async () => {
  const { processInfo } = await root.send('SystemInfo.getProcessInfo');
  return Object.fromEntries(
    ['GPU', 'renderer'].map((type) => [
      type,
      processInfo.filter((p) => p.type === type).reduce((sum, p) => sum + p.cpuTime, 0),
    ]),
  );
};

/** Frame gaps over `ms`, while nothing or something (`act`) happens, and what those frames cost. */
async function rhythm(ms, act) {
  const before = await processes();
  const [frames] = await Promise.all([
    page.evaluate(
      (ms) =>
        new Promise((done) => {
          const probe = window.__probe;
          const { draws, raf } = probe;
          const canvas = document.querySelector('canvas');
          canvas?.setAttribute('data-sample', '');
          performance.clearMarks();
          const gaps = [];
          let last = 0;
          const start = performance.now();
          const step = (now) => {
            if (last) gaps.push(now - last);
            last = now;
            if (now - start < ms) return void probe.pure(step);
            canvas?.removeAttribute('data-sample');
            const marks = performance.getEntriesByName('pr:frame').map((entry) => entry.startTime);
            const drawn = marks.slice(1).map((at, i) => at - marks[i]);
            const stat = (list) => {
              const s = [...list].sort((a, b) => a - b);
              const at = (q) =>
                s.length ? Number(s[Math.min(s.length - 1, Math.floor(s.length * q))].toFixed(1)) : null;
              return { n: s.length, median: at(0.5), p95: at(0.95), worst: at(1) };
            };
            const seconds = (now - start) / 1000;
            done({
              page: stat(gaps),
              stage: stat(drawn),
              drawsPerSecond: Math.round((probe.draws - draws) / seconds),
              callbacksPerSecond: Math.round((probe.raf - raf) / seconds),
              buffer: canvas ? [canvas.width, canvas.height] : null,
            });
          };
          probe.pure(step);
        }),
      ms,
    ),
    act?.(),
  ]);
  const after = await processes();
  const share = (type) => Number((((after[type] - before[type]) / (ms / 1000)) * 100).toFixed(1));
  return { ...frames, cpuPercent: { gpuProcess: share('GPU'), page: share('renderer') } };
}

async function weigh() {
  await cdp.send('HeapProfiler.collectGarbage');
  await page.waitForTimeout(150);
  await cdp.send('HeapProfiler.collectGarbage');
  const { metrics } = await cdp.send('Performance.getMetrics');
  const m = Object.fromEntries(metrics.map(({ name, value }) => [name, value]));
  const inside = await page.evaluate(() => {
    const p = window.__probe;
    return {
      gl: { ...p.live },
      made: { ...p.made },
      textureMB: Number((p.bytes() / 1048576).toFixed(1)),
      globalListeners: p.listeners(),
      repeated: p.listenersBy(),
      timers: p.timers(),
      canvases: p.contexts,
      animations: document.getAnimations().filter((a) => a.playState === 'running').length,
      elements: document.querySelectorAll('*').length,
    };
  });
  return {
    heapMB: Number((m.JSHeapUsedSize / 1048576).toFixed(1)),
    nodes: m.Nodes,
    listeners: m.JSEventListeners,
    documents: m.Documents,
    ...inside,
  };
}

/** Follow a link of the site itself, the way a visitor does. */
async function go(path) {
  await page.evaluate((path) => {
    const link =
      document.querySelector(`main a[href="${path}"]`) ??
      document.querySelector(`[data-dock] a[href="${path}"]`) ??
      document.querySelector(`header a[href="${path}"]`);
    if (link) return void link.click();
    const parent = path.startsWith('/projects/') ? '/projects' : '/';
    document.querySelector(`a[href="${parent}"]`)?.click();
  }, path);
  const arrived = await page
    .waitForFunction((path) => location.pathname === path, path, { timeout: 2500 })
    .then(() => true)
    .catch(() => false);
  if (!arrived) {
    /* No link to it here: over the list of projects or the home page, still inside the application. */
    await page.waitForTimeout(500);
    await page.evaluate((path) => document.querySelector(`a[href="${path}"]`)?.click(), path);
    await page.waitForFunction((path) => location.pathname === path, path, { timeout: 8000 });
  }
  await page.waitForTimeout(650);
}

async function scrollThrough(ms = 900) {
  await page.evaluate(
    (ms) =>
      new Promise((done) => {
        const end = Math.min(document.documentElement.scrollHeight - innerHeight, 5200);
        const start = performance.now();
        const step = (now) => {
          const k = Math.min(1, (now - start) / ms);
          scrollTo(0, end * k);
          if (k < 1) window.__probe.pure(step);
          else done();
        };
        window.__probe.pure(step);
      }),
    ms,
  );
}

const report = { label, baseURL, browser: browser.version(), rounds: [], hover: [], problems };
report.gpu = await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
});

report.start = { ...(await weigh()), idle: await rhythm(2500) };
let navigations = 0;
for (let round = 0; round < rounds; round++) {
  for (const path of ROUTES) {
    await go(path);
    navigations++;
    await scrollThrough();
  }
  await page.waitForTimeout(900);
  const state = { round: round + 1, navigations, ...(await weigh()), idle: await rhythm(2000) };
  report.rounds.push(state);
  console.log(
    `${label} round ${round + 1}: heap ${state.heapMB} MB, nodes ${state.nodes}, listeners ${state.listeners}/${state.globalListeners}, ` +
      `textures ${state.gl.Texture} (${state.textureMB} MB), programs ${state.gl.Program}, buffers ${state.gl.Buffer}, ` +
      `home idle ${state.idle.stage.median}/${state.idle.stage.p95} ms, canvas ${state.idle.buffer?.join('x')}, ` +
      `draws/s ${state.idle.drawsPerSecond}, cpu gpu ${state.idle.cpuPercent.gpuProcess}% page ${state.idle.cpuPercent.page}%`,
  );
}

/* Rapid changes of mind on the dock, then the same rhythm again. */
const links = page.locator('[data-dock] a');
const boxes = [];
for (let i = 0; i < (await links.count()); i++) {
  const box = await links.nth(i).boundingBox();
  if (box) boxes.push([box.x + box.width / 2, box.y + box.height / 2]);
}
report.hover = await rhythm(4000, async () => {
  const until = Date.now() + 3800;
  for (let i = 0; Date.now() < until; i++) {
    await page.mouse.move(...boxes[(i * 5) % boxes.length], { steps: 2 });
    await page.waitForTimeout(55);
  }
});
await page.mouse.move(720, 300);
await page.waitForTimeout(1200);

/* History, both ways. */
for (let i = 0; i < 6; i++) {
  await page.goBack();
  await page.waitForTimeout(350);
}
for (let i = 0; i < 6; i++) {
  await page.goForward();
  await page.waitForTimeout(350);
}
await page.waitForTimeout(1500);

/* A tab in the background must not draw. */
const other = await contextOf.newPage();
await other.goto('about:blank');
await other.bringToFront();
await page.evaluate(() => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  document.dispatchEvent(new Event('visibilitychange'));
});
const hidden = await page.evaluate(async () => {
  const from = window.__probe.draws;
  await new Promise((done) => setTimeout(done, 1500));
  return window.__probe.draws - from;
});
await page.evaluate(() => {
  delete document.hidden;
  document.dispatchEvent(new Event('visibilitychange'));
});
await other.close();
await page.bringToFront();
await page.waitForTimeout(600);
report.background = { drawsInBackground: hidden };
report.end = { ...(await weigh()), idle: await rhythm(2500) };
report.navigations = navigations;

await mkdir(out, { recursive: true });
await writeFile(`${out}/${label}.json`, JSON.stringify(report, null, 2));
console.log(
  `${label}: rapid hover ${report.hover.stage.median}/${report.hover.stage.p95}/${report.hover.stage.worst} ms, ` +
    `background draws ${hidden}, problems ${problems.length}, ${report.gpu.slice(0, 60)}`,
);
if (problems.length) console.log([...new Set(problems)].slice(0, 8).join('\n'));
await browser.close();
