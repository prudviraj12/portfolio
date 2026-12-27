import {
  CanvasTexture,
  InstancedBufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  type Texture,
} from 'three';
import { rupees, SAMPLES } from '@/features/projects/ledgerly/claims';
import { seeded } from '@/lib/math';
import { instanced, room, ROOM } from './hall';

type Part = 'open' | 'problem' | 'read' | 'claim' | 'build' | 'entries';
/** Part of the page, place in the window's width, place below the top of the part in window heights, depth, width in pixels. */
type Slip = readonly [part: Part, x: number, y: number, z: number, width: number, turn: number];

/** Placed by hand, so that none of them ever passes behind a paragraph at full brightness. Far ones first. */
const SLIPS: readonly Slip[] = [
  ['open', 0.09, 0.2, -11, 74, 0.5],
  ['open', 0.38, 0.13, -12, 60, -0.7],
  ['open', 0.47, 0.44, -10, 66, 0.3],
  ['open', 0.62, 0.16, -13, 52, 1.1],
  ['open', 0.78, 0.2, -9, 72, -0.4],
  ['open', 0.94, 0.37, -8, 92, 0.6],
  ['problem', 0.88, 0.05, -9, 84, 0.9],
  ['problem', 0.05, 0.34, -9, 88, -0.5],
  ['problem', 0.3, 0.62, -8, 92, 0.4],
  ['problem', 0.46, 0.1, -10, 76, -1.0],
  ['read', 0.93, 0.16, -8, 88, 0.5],
  ['read', 0.95, 0.72, -7, 104, -0.6],
  ['claim', 0.03, 0.9, -8, 86, 0.8],
  ['claim', 0.43, 0.5, -9, 72, -0.4],
  ['build', 0.05, 0.62, -9, 88, 0.6],
  ['build', 0.3, 1.02, -8, 80, -0.8],
  ['entries', 0.5, 0.05, -9, 84, 0.6],
  ['entries', 0.86, 0.02, -10, 72, -0.4],
  ['open', 0.045, 0.62, -3.5, 128, -0.35],
  ['open', 0.905, 0.76, -3, 150, 0.45],
  ['problem', 0.93, 0.5, -3.5, 138, -0.6],
  ['problem', 0.4, 0.42, -4, 120, 0.7],
  ['read', 0.02, 0.05, -3, 120, 0.35],
  ['claim', 0.975, 0.3, -3.5, 124, -0.5],
  ['build', 0.02, 0.2, -3, 132, 0.5],
  ['entries', 0.03, 0.62, -3.5, 128, -0.4],
  ['open', 0.985, 0.12, 2.6, 330, -0.35],
  ['open', 0.0, 1.0, 2.9, 360, 0.5],
  ['problem', 1.0, 0.72, 2.8, 360, 0.55],
  ['read', 1.0, 0.98, 2.6, 300, -0.4],
  ['claim', -0.01, 0.62, 2.7, 300, 0.3],
  ['build', -0.01, 0.86, 2.8, 330, -0.45],
];
const NEAR = SLIPS.filter(([, , , z]) => z > 0).length;

const SLIP_VERTEX = /* glsl */ `
uniform vec2 uWindow;
uniform float uUnit;
uniform float uScrolled;  /* CSS pixels */
uniform float uClock;
uniform float uCalm;
uniform float uSmall;     /* share of the size, on narrow windows */
uniform vec2 uHand;       /* pointer in CSS pixels */
attribute vec4 aHome;     /* share of the width, pixels from the top of the page, depth, width in pixels */
attribute vec4 aPose;     /* turn, lean, proportions, chance */
attribute vec4 aCut;      /* part of the printed sheet */
varying vec2 vUv;
varying vec2 vPrint;
varying vec3 vN;
varying vec4 vKind;       /* depth, width, height, chance */
mat3 around(vec3 a) {
  vec3 s = sin(a), c = cos(a);
  return mat3(c.z, s.z, 0.0, -s.z, c.z, 0.0, 0.0, 0.0, 1.0)
    * mat3(c.y, 0.0, -s.y, 0.0, 1.0, 0.0, s.y, 0.0, c.y)
    * mat3(1.0, 0.0, 0.0, 0.0, c.x, s.x, 0.0, -s.x, c.x);
}
void main() {
  float wide = aHome.w * uSmall;
  float grown = (8.0 - aHome.z) / 8.0;
  /* Things far away pass slower than the page, things close by pass faster. */
  float rate = mix(1.0 / grown, 1.0, uCalm);
  vec2 px = vec2(aHome.x * uWindow.x, uWindow.y * 0.5 + (aHome.y - uScrolled - uWindow.y * 0.5) * rate);
  float t = uClock + aPose.w * 60.0;
  px += vec2(sin(t * 0.23), cos(t * 0.19)) * (10.0 + 6.0 / grown);
  /* A hand that passes by moves the air. */
  vec2 off = px - uHand;
  float breeze = exp(-dot(off, off) / 32000.0) * (1.0 - uCalm);
  px += normalize(off + 0.01) * breeze * 34.0;
  vec3 turn = vec3(aPose.y + 0.22 * sin(t * 0.31) + breeze * 0.5, 0.45 * sin(aPose.w * 40.0) + 0.26 * sin(t * 0.27 + 1.7) - breeze * 0.6, aPose.x + 0.10 * sin(t * 0.17) + (aHome.y - uScrolled - uWindow.y * 0.5) / uWindow.y * 0.16 * (1.0 - uCalm));
  vec2 q = position.xy;
  float curl = 0.30 + 0.25 * aPose.w;
  float bend = sin(aPose.w * 50.0) * 0.5;
  vec3 at = vec3(q.x, q.y * aPose.z, (q.y * q.y - 0.08) * curl * aPose.z + q.x * q.y * bend * 0.4);
  vec3 n = normalize(vec3(-q.y * bend * 0.4, -2.0 * q.y * curl - q.x * bend * 0.4 / aPose.z, 1.0));
  mat3 m = around(turn);
  vec3 w = vec3((px.x - uWindow.x * 0.5) * grown, (uWindow.y * 0.5 - px.y) * grown, 0.0) * uUnit;
  w.z = aHome.z;
  w += m * at * wide * uUnit * grown;
  vN = m * n;
  vUv = uv;
  vPrint = aCut.xy + uv * aCut.zw;
  vKind = vec4(aHome.z, wide, wide * aPose.z, aPose.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}
`;
const SLIP_FRAGMENT = /* glsl */ `
${ROOM}
uniform sampler2D uInk;
uniform float uShown;
varying vec2 vUv;
varying vec2 vPrint;
varying vec3 vN;
varying vec4 vKind;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ragged(float x) {
  float i = floor(x), f = fract(x);
  return mix(hash(vec2(i, 3.0)), hash(vec2(i + 1.0, 3.0)), f * f * (3.0 - 2.0 * f));
}
void main() {
  float near = smoothstep(0.5, 2.5, vKind.x);
  vec2 size = vKind.yz;
  float seed = vKind.w * 97.0;
  /* Torn across, sometimes down one side as well. The other sides were cut by the printer. */
  float across = vUv.x * size.x, down = vUv.y * size.y;
  float bite = size.x * 0.085;
  float low = down - bite * (0.75 * ragged(across / size.x * 7.0 + seed) + 0.25 * ragged(across / size.x * 26.0 + seed)) - 2.0;
  float high = size.y - down - bite * 1.3 * (0.75 * ragged(across / size.x * 6.0 + seed + 40.0) + 0.25 * ragged(across / size.x * 23.0 + seed)) - 2.0;
  float right = size.x - across - (vKind.w > 0.55 ? bite * (0.7 * ragged(down / size.x * 8.0 + seed) + 0.3 * ragged(down / size.x * 27.0 + seed)) : 0.0);
  float edge = min(min(low, high), min(across, right));
  float soft = mix(0.9, 13.0, near);
  float alpha = smoothstep(-0.2, soft, edge) * uShown;
  if (alpha < 0.01) discard;
  vec2 px = vec2(gl_FragCoord.x, uWindow.y * uRatio - gl_FragCoord.y) / uRatio;
  vec3 n = normalize(vN);
  bool back = !gl_FrontFacing;
  if (back) n = -n;
  float ink = (1.0 - texture2D(uInk, vPrint, near * 3.6).r) * (back ? 0.12 : 0.92);
  float rim = smoothstep(3.2, 0.6, min(min(low, high), vKind.w > 0.55 ? right : 1e3)) * (1.0 - near);
  vec3 paper = mix(vec3(0.84, 0.79, 0.68), vec3(0.030, 0.034, 0.034), ink) + rim * 0.08;
  float key = max(dot(n, normalize(vec3(-0.5, 0.6, 0.62))), 0.0);
  /* Thin paper: the light of the hall shines through it from behind. */
  float through = pow(1.0 - abs(n.z), 1.5) * 0.55 + 0.20 * (1.0 - key);
  vec3 light = vec3(0.235, 0.228, 0.200) * key + vec3(0.010, 0.018, 0.014) + EMERALD * through * (0.05 + 0.42 * uBeam.x);
  light += EMERALD * glare(px) * 1.5 + vec3(0.5) * glare(px) * 0.12;
  vec3 color = paper * light;
  float far = smoothstep(-2.0, -13.0, vKind.x);
  color = mix(color, vec3(0.0070, 0.0165, 0.0120), far * 0.58);
  color *= mix(1.0, 0.42, near) * (1.0 - 0.86 * hush(px));
  gl_FragColor = vec4(pow(max(color, 0.0), vec3(0.4545)), alpha);
}
`;

/** Three printed sheets side by side: the sample receipts of the page, and nothing else. */
function printSheet(family: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#000';
  SAMPLES.forEach((sample, i) => {
    const left = i * 341 + 26;
    const right = (i + 1) * 341 - 26;
    let y = 58;
    const write = (a: string, b = '', size = 21, step = 34): void => {
      g.font = `500 ${size}px ${family}`;
      g.textAlign = b ? 'left' : 'center';
      g.fillText(a, b ? left : (left + right) / 2, y, b ? 190 : 290);
      if (b) {
        g.textAlign = 'right';
        g.fillText(b, right, y);
      }
      y += step;
    };
    write(sample.merchant, '', 32, 38);
    write(sample.place);
    write('Sample receipt', '', 21, 50);
    write('Date', sample.date);
    write('Invoice', sample.invoice, 21, 50);
    for (const line of sample.lines) write(line.text, line.amount);
    y += 18;
    write('Tax included', sample.tax.toFixed(2), 21, 46);
    write('Total', rupees(sample.total), 32, 60);
    write('Thank you', '', 21, 30);
    const random = seeded(i + 3);
    for (let x = left; x < right - 6;) {
      const bar = 2 + Math.floor(random() * 3) * 2;
      g.fillRect(x, y, bar, 76);
      x += bar + 2 + Math.floor(random() * 3) * 2;
    }
  });
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  return texture;
}

export type Tops = Readonly<Record<Part, number>>;

/** Scraps of receipts in the air, at every depth between the far end of the hall and the visitor's eye. */
export function createSlips(unit: { value: number }) {
  const own = {
    uUnit: unit,
    uScrolled: { value: 0 },
    uCalm: { value: 0 },
    uSmall: { value: 1 },
    uHand: { value: new Vector2(-1e4, -1e4) },
    uShown: { value: 0 },
    uInk: { value: null as Texture | null },
  };
  const uniforms = { ...room, ...own };
  const random = seeded(11);
  const plane = new PlaneGeometry(1, 1, 4, 10);
  const layer = (list: readonly Slip[], order: number, name: string) => {
    const homes = new InstancedBufferAttribute(new Float32Array(list.length * 4), 4);
    const pose = new Float32Array(list.length * 4);
    const cut = new Float32Array(list.length * 4);
    list.forEach(([, , , , , turn], i) => {
      const height = 0.24 + random() * 0.3;
      const column = Math.floor(random() * 3);
      const wide = random() > 0.5 ? 0.31 : 0.24;
      pose.set([turn, (random() - 0.5) * 0.7, (height * 768) / (wide * 1024), random()], i * 4);
      cut.set(
        [column / 3 + (0.333 - wide) * random(), 0.06 + random() * (0.9 - height), wide, height],
        i * 4,
      );
    });
    const geometry = instanced(plane, list.length);
    geometry.setAttribute('aHome', homes);
    geometry.setAttribute('aPose', new InstancedBufferAttribute(pose, 4));
    geometry.setAttribute('aCut', new InstancedBufferAttribute(cut, 4));
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        name,
        vertexShader: SLIP_VERTEX,
        fragmentShader: SLIP_FRAGMENT,
        uniforms,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        side: 2,
      }),
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    return { mesh, homes, list };
  };
  const far = layer(SLIPS.slice(0, -NEAR), 1, 'slips');
  const near = layer(SLIPS.slice(-NEAR), 2.5, 'slips-near');
  return {
    far: far.mesh,
    near: near.mesh,
    uniforms: own,
    /** Give every scrap its place on the page, whenever the page has been laid out anew. */
    settle(tops: Tops, height: number): void {
      for (const { homes, list } of [far, near]) {
        list.forEach(([part, x, y, z, width], i) => homes.setXYZW(i, x, tops[part] + y * height, z, width));
        homes.needsUpdate = true;
      }
    },
    print(family: string): void {
      own.uInk.value?.dispose();
      own.uInk.value = printSheet(family);
    },
  };
}
