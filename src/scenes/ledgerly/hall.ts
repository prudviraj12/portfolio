import {
  BoxGeometry,
  type BufferGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  type Vector3,
  Vector4,
} from 'three';
import { FOCUS } from '@/features/projects/ledgerly/journey';
import { seeded } from '@/lib/math';

/** Places where copy stands. The hall is dimmed behind them, as many as can be in the window at the same time. */
export const HUSHED = 6;

/** Values that everything in the hall shares. One object each, so one assignment reaches every material. */
export const room = {
  /** CSS pixels. */
  uWindow: { value: new Vector2(1, 1) },
  /** Device pixels per CSS pixel. */
  uRatio: { value: 1 },
  uAspect: { value: 1.6 },
  /** Centre and half size in CSS pixels. */
  uHush: { value: Array.from({ length: HUSHED }, () => new Vector4(0, 0, -1e5, -1e5)) },
  /** The metal as a light: centre and half length in CSS pixels, brightness. */
  uBar: { value: new Vector4() },
  /** The eye: sine and cosine of the pitch, height, place along the hall. */
  uEye: { value: new Vector4(0, 1, 2.3, 9) },
  /** Shift of the eye with the pointer. */
  uAside: { value: 0 },
  /** Light at the end of the hall: strength, half its length, height above the ledger, distance. */
  uBeam: { value: new Vector4(0, 11, 1.5, 46) },
  uGrow: { value: 0 },
  uClock: { value: 0 },
};

const N = FOCUS.toFixed(2);

export const ROOM = /* glsl */ `
uniform vec2 uWindow;
uniform float uRatio;
uniform vec4 uHush[${HUSHED}];
uniform vec4 uBar;
uniform vec4 uEye;
uniform float uAside;
uniform vec4 uBeam;
const float FOCUS = ${N};
const vec3 EMERALD = vec3(0.090, 0.480, 0.270);
/* How much copy stands here, 0 to 1. In CSS pixels from the upper left. */
float hush(vec2 px) {
  float most = 0.0;
  for (int i = 0; i < ${HUSHED}; i++)
    most = max(most, 1.0 - smoothstep(0.0, 150.0, length(max(abs(px - uHush[i].xy) - uHush[i].zw, 0.0))));
  return most;
}
/* The scanner shines on whatever is near it. */
float glare(vec2 px) {
  vec2 q = vec2(max(abs(px.x - uBar.x) - uBar.z, 0.0), px.y - uBar.y);
  float r = dot(q, q);
  return uBar.w * (0.62 / (1.0 + r / 5200.0) + 0.25 / (1.0 + r / 60000.0));
}
/* What the air looks like above (or below) the horizon, in linear light. */
vec3 haze(float up, float x) {
  float reach = uBeam.y * FOCUS / uBeam.w;
  float side = max(abs(x) - reach, 0.0);
  float ends = 1.0 / (1.0 + side * side * 3.2);
  float glow = 0.20 * exp(-up * 7.0) + 0.060 * exp(-up * 1.7);
  return vec3(0.0052, 0.0072, 0.0061) + EMERALD * glow * ends * uBeam.x;
}
`;

/** For everything that is not the backdrop, which brings its own. */
const TOOLS = /* glsl */ `
float sat(float x) { return clamp(x, 0.0, 1.0); }
float hash11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
vec3 finish(vec3 c) { return pow(max(c, 0.0), vec3(0.4545)); }
vec2 pixel() { return vec2(gl_FragCoord.x, uWindow.y * uRatio - gl_FragCoord.y) / uRatio; }
`;

/** From the hall into the window. Everything keeps its depth far behind the metal. */
const LOOK = /* glsl */ `
uniform float uAspect;
vec4 look(vec3 at, out float away) {
  vec3 v = at - vec3(uAside, uEye.z, uEye.w);
  away = -uEye.x * v.y - uEye.y * v.z;
  return vec4(v.x * FOCUS / uAspect, (uEye.y * v.y - uEye.x * v.z) * FOCUS, away * 0.9999 - 0.0139, away);
}
`;

/** Cut edges of many sheets of paper. `v` counts sheets. */
export const PAPER_EDGE = /* glsl */ `
float edges(float v, float seed) {
  float fw = fwidth(v);
  float sheet = floor(v), f = v - sheet;
  float gap = smoothstep(0.0, 0.34, f) * smoothstep(1.0, 0.82, f);
  float tone = 0.62 + 0.38 * hash11(sheet + seed * 91.7);
  return mix(tone * mix(0.42, 1.0, gap), 0.64, smoothstep(0.35, 1.1, fw));
}
/* The printed side of the uppermost receipt: a name, some lines, a sum. Dashes only, nothing to read. */
float dashes(vec2 q, float seed) {
  float row = q.y * 15.0;
  float fw = fwidth(row);
  float line = floor(row), f = abs(fract(row) - 0.5);
  float long_ = 0.30 + 0.45 * hash11(line * 3.1 + seed * 17.0);
  float left = step(0.12, q.x) * step(q.x, 0.12 + long_ * 0.62);
  float right = step(0.74, q.x) * step(q.x, 0.88);
  float ink = smoothstep(0.24, 0.16, f) * max(left, right) * step(1.0, line) * step(line, 13.0);
  return ink * step(0.22, hash11(line * 1.7 + seed)) * (1.0 - smoothstep(0.3, 0.9, fw));
}
`;

/**
 * The hall itself, painted in one go: a ledger as a floor, ruled in green, lamps overhead that rule the darkness in
 * the same way, and a bar of light at the far end.
 */
export const HALL = /* glsl */ `
${ROOM}
uniform vec4 uSheets[2];  /* papers in front of the ledger: centre and size */
uniform vec2 uShade;      /* how dark their shadows are, and how close they lie to it */
uniform vec4 uWave;       /* a ring of light that runs outwards: centre, radius, strength */
uniform vec3 uWaveTone;
uniform float uDpr;

float rule(float at, float width) {
  float fw = fwidth(at);
  float d = abs(fract(at + 0.5) - 0.5) / max(fw, 1e-5);
  float half_ = width * 0.5 * uDpr;
  return (1.0 - smoothstep(half_ - 0.5, half_ + 0.6, d)) * (1.0 - smoothstep(0.10, 0.34, fw));
}
float box(vec2 p, vec2 half_) { vec2 d = abs(p) - half_; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }

vec3 backdrop(vec2 uv, vec2 p) {
  vec2 px = vec2(uv.x * uAspect, 1.0 - uv.y) * 2.0 / uPixel;
  float quiet = hush(px);
  float s = uEye.x, c = uEye.y;
  /* A ray through this pixel. */
  vec3 ray = vec3(p.x, c * p.y - s * FOCUS, -s * p.y - c * FOCUS);
  float up = p.y - FOCUS * s / max(c, 0.05);
  float smoke = 0.72 + 0.56 * clouds(vec2(p.x * 1.1 + uTime * 0.016, p.y * 2.6 - uScroll * 0.22));
  float ring = exp(-pow((length(px - uWave.xy) - uWave.z) / 120.0, 2.0)) * uWave.w;
  vec3 color;
  float fibre = 0.5;

  if (ray.y < 0.0) {
    float t = uEye.z / max(-ray.y, 1e-4);
    vec2 at = vec2(uAside + ray.x * t, uEye.w + ray.z * t);
    float away = t * FOCUS;
    float fw = fwidth(at.y);
    /* Bound in brushed slate cloth. Its grain is only there where it can be seen. */
    float close = 1.0 - smoothstep(0.014, 0.05, fw);
    if (close > 0.0)
      fibre = mix(0.5, noise(at * vec2(4.0, 168.0)) * 0.6 + noise(at * 117.0) * 0.4, close);
    color = vec3(0.0056, 0.0075, 0.0065) * (0.86 + 0.28 * fibre);

    float end = max(uBeam.w + at.y - uEye.w, 0.5);
    float lit = uBeam.x / (1.0 + end * end / 190.0);
    color += EMERALD * lit * 0.085 * (0.6 + 0.8 * fibre);

    float lines = rule(at.y * 2.0, 1.0) * 0.55 + rule(at.y * 0.4, 1.4) * 0.6;
    float columns = rule(at.x / 2.4, 1.2) + 0.7 * rule((at.x + 0.09) / 2.4, 1.0);
    color += EMERALD * (lines + columns) * (0.034 + lit * 0.22 + ring * 0.5) * (1.0 - 0.72 * quiet);

    /* The bar of light mirrored in the polished cover. */
    float rise = -ray.y / max(-ray.z, 0.02);
    float dip = (rise - uBeam.z / end) * 7.5;
    float across = max(abs(at.x + ray.x / max(-ray.z, 0.02) * end) - uBeam.y, 0.0);
    color += EMERALD * uBeam.x * (1.0 - 0.6 * quiet) * exp(-dip * dip) * 0.30 / (1.0 + across * across * 0.05) * (0.45 + 1.1 * fibre) * (0.8 + 0.4 * smoke);
    color = mix(haze(max(-up, 0.0) * 0.35, p.x) * smoke, color, exp(-away * away / 900.0));
  } else {
    color = haze(max(up, 0.0), p.x) * smoke;
    /* Lamps across the ceiling, one ruled line after the other. None behind the words in the header. */
    float t = 6.4 / max(ray.y, 1e-4);
    float over = (uEye.w + ray.z * t) / 3.4, side = abs(uAside + ray.x * t);
    float fw = fwidth(over);
    float d = abs(fract(over + 0.5) - 0.5);
    float lamp = exp(-d * d * 900.0) * 0.16 + (1.0 - smoothstep(fw * 0.6, fw * 1.7 + 0.004, d));
    float span = smoothstep(8.6, 8.2, side) * smoothstep(5.0, 5.4, side);
    color += mix(EMERALD, vec3(0.55, 0.95, 0.72), 0.35) * lamp * span * exp(-t * FOCUS / 17.0) * uBeam.x * (1.0 - smoothstep(0.16, 0.5, fw)) * 0.9 * smoothstep(60.0, 96.0, px.y);
    float high = (up - uBeam.z * 0.35 * FOCUS / uBeam.w);
    float reach = uBeam.y * FOCUS / uBeam.w;
    float ends = smoothstep(reach, reach - 0.02, abs(p.x + uAside * 0.02));
    color += vec3(0.62, 1.0, 0.80) * ends * uBeam.x * (1.0 - 0.85 * quiet) * (exp(-high * high * 90000.0) * 0.95 + exp(-abs(high) * 60.0) * 0.18);
  }

  color += vec3(0.055, 0.20, 0.125) * glare(px) * (0.7 + 0.6 * fibre);
  color += uWaveTone * ring * 0.05;

  /* Whatever lies on the ledger has a tight shadow, whatever hangs above it a wide and faint one. */
  float loose = 1.0 - uShade.y;
  for (int i = 0; i < 2; i++) {
    float shade = box(px - uSheets[i].xy - vec2(10.0 + 26.0 * loose, 18.0 + 40.0 * loose), uSheets[i].zw * 0.5 - 8.0);
    color *= 1.0 - uShade.x * smoothstep(46.0 + 90.0 * loose, -12.0, shade);
  }
  color *= 1.0 - 0.45 * quiet;
  vec2 corner = uv - 0.5;
  color *= 1.0 - 0.55 * dot(corner, corner);
  return pow(max(color, 0.0), vec3(0.4545));
}
`;

const ROWS = 22;
const DEEP = 2.35;
const LENGTH = ROWS * DEEP;
const CHUNKS = 3;

const PILE_VERTEX = /* glsl */ `
${ROOM}
${LOOK}
attribute vec4 aPile;   /* across, along, height, chance */
attribute vec3 aChunk;  /* lower and upper share of the pile, chance */
uniform float uGrow;
uniform float uClock;
varying vec4 vFace;     /* along the edge, height above the ledger, height of the pile, chance */
varying vec4 vLie;      /* normal, distance */
void main() {
  /* The hall never ends: piles that fell behind the eye stand up again at its far end. */
  float z = aPile.y + ${LENGTH.toFixed(2)} * floor((uEye.w + 4.5 - aPile.y) / ${LENGTH.toFixed(2)});
  float along = z - uEye.w;
  /* An aisle opens where papers and copy pass in front. */
  float aisle = max(smoothstep(4.2, 5.4, abs(aPile.x)), smoothstep(-1.0, -5.0, z));
  float grow = uGrow * aisle * smoothstep(${(-LENGTH + 5).toFixed(1)}, ${(-LENGTH + 12).toFixed(1)}, along);
  float tall = aPile.z * grow * (1.0 + 0.05 * sin(uClock * 0.45 + aPile.w * 40.0));
  float turn = (aPile.w - 0.5) * 0.5 + (aChunk.z - 0.5) * 0.16;
  float co = cos(turn), si = sin(turn);
  mat2 spin = mat2(co, -si, si, co);
  vec3 q = position * vec3(0.92, 1.0, 1.26);
  q.xz = spin * q.xz + (vec2(fract(aChunk.z * 7.3), fract(aChunk.z * 13.7)) - 0.5) * 0.07;
  q.y = mix(aChunk.x, aChunk.y, position.y) * tall;
  vec3 n = vec3(spin * normal.xz, normal.y).xzy;
  vFace = vec4(abs(normal.x) > 0.5 ? position.z + 0.5 : position.x + 0.5, normal.y > 0.5 ? position.z + 0.5 : q.y, tall, aPile.w + aChunk.z);
  float away;
  gl_Position = look(vec3(aPile.x + q.x, q.y, z + q.z), away);
  vLie = vec4(n, away);
  if (tall < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;
const PILE_FRAGMENT = /* glsl */ `
${ROOM}
${TOOLS}
${PAPER_EDGE}
uniform vec4 uWave;
uniform vec3 uWaveTone;
varying vec4 vFace;
varying vec4 vLie;
void main() {
  vec2 px = pixel();
  float quiet = hush(px);
  vec3 n = normalize(vLie.xyz);
  bool top = n.y > 0.5;
  float tone = top ? 0.86 - 0.62 * dashes(vFace.xy, vFace.w) : edges(vFace.y / 0.034, vFace.w);
  vec3 paper = vec3(0.80, 0.745, 0.640) * tone;
  float end = max(uBeam.w - vLie.w, 1.0);
  float back = uBeam.x / (1.0 + end * end / 260.0);
  /* A soft lamp on the upper left in front, the green one behind, and little light between the piles. */
  float key = max(dot(n, normalize(vec3(-0.55, 0.62, 0.56))), 0.0);
  vec3 light = vec3(0.150, 0.146, 0.128) * key + vec3(0.012, 0.022, 0.017);
  light += EMERALD * back * (top ? 0.95 : 0.30 + 0.5 * max(-n.z, 0.0));
  if (!top) light *= mix(0.22, 1.0, smoothstep(0.0, 0.75, vFace.y));
  vec3 color = paper * light;
  color += paper * EMERALD * glare(px) * 0.9;
  float ring = exp(-pow((length(px - uWave.xy) - uWave.z) / 120.0, 2.0)) * uWave.w;
  color += paper * uWaveTone * ring * 0.5;
  float up = gl_FragCoord.y / (uWindow.y * uRatio) * 2.0 - 1.0 - FOCUS * uEye.x / max(uEye.y, 0.05);
  vec3 air = haze(abs(up) * 0.5, (px.x * 2.0 - uWindow.x) / uWindow.y);
  color = mix(air, color, exp(-vLie.w * vLie.w / 760.0));
  color *= 1.0 - 0.80 * quiet;
  gl_FragColor = vec4(finish(color), 1.0);
}
`;

const SHADOW_VERTEX = /* glsl */ `
${ROOM}
${LOOK}
attribute vec4 aPile;
uniform float uGrow;
varying vec2 vUv;
varying float vDark;
void main() {
  float z = aPile.y + ${LENGTH.toFixed(2)} * floor((uEye.w + 4.5 - aPile.y) / ${LENGTH.toFixed(2)});
  float aisle = max(smoothstep(4.2, 5.4, abs(aPile.x)), smoothstep(-1.0, -5.0, z));
  float tall = aPile.z * uGrow * aisle;
  vUv = position.xy * 2.0;
  float away;
  /* The light comes from behind, so the shadow falls towards the visitor. */
  gl_Position = look(vec3(aPile.x + position.x * 2.3, 0.002, z + 0.45 + position.y * (2.6 + tall)), away);
  vDark = smoothstep(0.0, 0.3, tall) * exp(-away * away / 700.0);
}
`;
const SHADOW_FRAGMENT = /* glsl */ `
varying vec2 vUv;
varying float vDark;
void main() {
  float a = smoothstep(1.0, 0.25, length(vUv));
  gl_FragColor = vec4(0.0, 0.0, 0.0, a * vDark * 0.72);
}
`;

/** The front row of the chart. Its heights rise from left to right, and a line runs along its tops. */
export const FRONT = {
  z: -3.2,
  step: 1.42,
  heights: [0.7, 0.9, 0.55, 0.62, 0.42, 0.66, 0.58, 0.84, 0.74, 1.02, 0.92, 1.36, 1.24, 1.72, 2.05, 2.5],
} as const;
export const frontAt = (i: number): number => (i - (FRONT.heights.length - 1) / 2) * FRONT.step;

/** Hundreds of piles in one draw call, and their shadows in another. */
export function createPiles(wave: { uWave: { value: Vector4 }; uWaveTone: { value: Vector3 } }) {
  const random = seeded(42);
  const piles: [number, number, number, number][] = [];
  FRONT.heights.forEach((height, i) => piles.push([frontAt(i), FRONT.z, height, 0.32 + 0.36 * random()]));
  for (let row = 0; row < ROWS; row++)
    for (let column = 0; column < 13; column++) {
      const x = (column - 6) * 1.86 + (random() - 0.5) * 0.5;
      const z = FRONT.z - 2.6 - row * DEEP + (random() - 0.5) * 0.7;
      /* Lower along the aisle, higher towards both sides, with gaps. */
      const height = (0.28 + 1.9 * random() ** 1.8) * (0.55 + Math.min(Math.abs(x) / 11, 1) * 0.75);
      const chance = random();
      if (random() < 0.84) piles.push([x, z, height, chance]);
    }
  const instances = piles.length * CHUNKS;
  const pile = new Float32Array(instances * 4);
  const chunk = new Float32Array(instances * 3);
  piles.forEach((values, i) => {
    let low = 0;
    for (let c = 0; c < CHUNKS; c++) {
      const high = c === CHUNKS - 1 ? 1 : (c + 0.65 + random() * 0.7) / CHUNKS;
      pile.set(values, (i * CHUNKS + c) * 4);
      chunk.set([low, high, random()], (i * CHUNKS + c) * 3);
      low = high;
    }
  });
  const box = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const geometry = instanced(box, instances);
  geometry.setAttribute('aPile', new InstancedBufferAttribute(pile, 4));
  geometry.setAttribute('aChunk', new InstancedBufferAttribute(chunk, 3));
  const uniforms = { ...room, ...wave };
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      name: 'piles',
      vertexShader: PILE_VERTEX,
      fragmentShader: PILE_FRAGMENT,
      uniforms,
      toneMapped: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -50;

  const flat = new PlaneGeometry(1, 1);
  const floor = instanced(flat, piles.length);
  floor.setAttribute('aPile', new InstancedBufferAttribute(new Float32Array(piles.flat()), 4));
  const shadows = new Mesh(
    floor,
    new ShaderMaterial({
      name: 'pile-shadows',
      vertexShader: SHADOW_VERTEX,
      fragmentShader: SHADOW_FRAGMENT,
      uniforms: room,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: 2,
    }),
  );
  shadows.frustumCulled = false;
  shadows.renderOrder = -40;
  return { mesh, shadows };
}

/** A geometry that is drawn many times and shares its corners with the original. */
export function instanced(source: BufferGeometry, count: number): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  geometry.index = source.index;
  geometry.setAttribute('position', source.getAttribute('position'));
  geometry.setAttribute('normal', source.getAttribute('normal'));
  geometry.setAttribute('uv', source.getAttribute('uv'));
  geometry.instanceCount = count;
  return geometry;
}
