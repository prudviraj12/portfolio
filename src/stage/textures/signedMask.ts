import { ClampToEdgeWrapping, DataTexture, LinearFilter, RedFormat, UnsignedByteType } from 'three';

const FAR = 1e12;

/** Exact one-dimensional squared distance transform (Felzenszwalb and Huttenlocher). */
function transform(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -FAR;
  z[1] = FAR;
  for (let q = 1; q < n; q++) {
    let s = 0;
    do {
      const r = v[k]!;
      s = (f[q]! - f[r]! + q * q - r * r) / (q - r) / 2;
    } while (s <= z[k]! && --k > -1);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = FAR;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1]! < q) k++;
    const r = v[k]!;
    d[q] = (q - r) * (q - r) + f[r]!;
  }
}

function distanceSquared(grid: Float64Array, size: number): void {
  const f = new Float64Array(size);
  const d = new Float64Array(size);
  const v = new Int32Array(size);
  const z = new Float64Array(size + 1);
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) f[y] = grid[y * size + x]!;
    transform(f, size, d, v, z);
    for (let y = 0; y < size; y++) grid[y * size + x] = d[y]!;
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) f[x] = grid[y * size + x]!;
    transform(f, size, d, v, z);
    for (let x = 0; x < size; x++) grid[y * size + x] = d[x]!;
  }
}

/**
 * Coverage (0 to 1, row 0 at the bottom) to a signed distance texture. 0.5 is the outline.
 * Partly covered pixels say how far away the outline is, which keeps curves smooth when enlarged.
 */
export function coverageToTexture(coverage: Float32Array, size: number, spread = 14): DataTexture {
  const outside = new Float64Array(size * size);
  const inside = new Float64Array(size * size);
  for (let i = 0; i < coverage.length; i++) {
    const amount = coverage[i]!;
    const gap = 0.5 - amount;
    outside[i] = amount >= 1 ? 0 : amount <= 0 ? FAR : Math.max(0, gap) ** 2;
    inside[i] = amount <= 0 ? 0 : amount >= 1 ? FAR : Math.max(0, -gap) ** 2;
  }
  distanceSquared(outside, size);
  distanceSquared(inside, size);
  const data = new Uint8Array(size * size);
  for (let i = 0; i < data.length; i++) {
    const signed = Math.sqrt(inside[i]!) - Math.sqrt(outside[i]!);
    data[i] = Math.max(0, Math.min(255, Math.round((signed / spread) * 127.5 + 127.5)));
  }
  const texture = new DataTexture(data, size, size, RedFormat, UnsignedByteType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

const kept = new Map<string, Promise<DataTexture>>();
let queue: Promise<unknown> = Promise.resolve();

const pause = (): Promise<void> =>
  new Promise((resolve) => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(() => resolve(), { timeout: 120 });
    else setTimeout(resolve, 24);
  });

/**
 * Engraving mask for an inline SVG, made once per visit and shared. Masks are made one at a time in idle
 * moments because each takes a noticeable part of a frame. Do not dispose the result.
 */
export function engraving(name: string, svg: SVGElement): Promise<DataTexture> {
  const existing = kept.get(name);
  if (existing) return existing;
  const made = queue.then(pause).then(() => svgToMask(svg));
  queue = made.catch(() => {});
  made.catch(() => kept.delete(name));
  kept.set(name, made);
  return made;
}

/** Turn an inline SVG from the page into an engraving mask. */
export async function svgToMask(svg: SVGElement, size = 192, inset = 0.06): Promise<DataTexture> {
  const copy = svg.cloneNode(true) as SVGElement;
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', String(size));
  copy.setAttribute('height', String(size));
  copy.removeAttribute('class');
  copy.setAttribute('style', 'color:#fff');
  /* Lighter parts of a drawing are as solid as the rest. */
  for (const part of copy.querySelectorAll('[opacity]')) part.removeAttribute('opacity');
  const image = new Image();
  image.decoding = 'async';
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(copy.outerHTML)}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('2D canvas unavailable');
  const pad = size * inset;
  context.drawImage(image, pad, pad, size - pad * 2, size - pad * 2);
  const pixels = context.getImageData(0, 0, size, size).data;
  const coverage = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      coverage[(size - 1 - y) * size + x] = (pixels[i]! / 255) * (pixels[i + 3]! / 255);
    }
  }
  return coverageToTexture(coverage, size);
}
