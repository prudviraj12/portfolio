import {
  BoxGeometry,
  InstancedBufferAttribute,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  ShaderMaterial,
  Vector4,
} from 'three';
import { seeded } from '@/lib/math';
import { instanced, PAPER_EDGE, room, ROOM } from './hall';

/** Three claims that can be chosen, and three piles that carry what was learned. */
export const STACKS = 6;
const SLABS = 58;

const PLACE = /* glsl */ `
uniform vec2 uWindow;
uniform float uUnit;
vec4 onPage(vec2 px) {
  return projectionMatrix * viewMatrix * vec4((px.x - uWindow.x * 0.5) * uUnit, (uWindow.y * 0.5 - px.y) * uUnit, 0.0, 1.0);
}
`;

const SLAB_VERTEX = /* glsl */ `
${PLACE}
attribute vec3 aSlab;            /* which pile, which layer, chance */
uniform vec4 uPiles[${STACKS}];  /* middle of the foot and size, in CSS pixels */
uniform vec4 uForms[${STACKS}];  /* depth, thickness of a layer, turn, height of the limit */
uniform vec4 uMoods[${STACKS}];  /* light, share that is settled, over the limit, taken in hand */
varying vec4 vFace;              /* along the edge, height, height of the pile, chance */
varying vec3 vN;
varying vec4 vMood;
varying float vLimit;
void main() {
  int i = int(aSlab.x + 0.5);
  vec4 pile = uPiles[i], form = uForms[i];
  float low = aSlab.y * form.y, high = min(low + form.y * 0.96, pile.w);
  float share = low / max(pile.w, 1.0);
  /* Taken in hand, the upper sheets come loose. */
  float loose = uMoods[i].w * smoothstep(0.35, 1.0, share);
  float turn = form.z + (aSlab.z - 0.5) * (0.10 + 0.34 * loose);
  float co = cos(turn), si = sin(turn);
  mat2 spin = mat2(co, -si, si, co);
  vec2 q = spin * (position.xz * vec2(pile.z, form.x));
  vec2 slip = vec2(fract(aSlab.z * 7.3) - 0.5, fract(aSlab.z * 13.7) - 0.5) * (4.0 + 16.0 * loose);
  float y = mix(low, high, position.y) + loose * (4.0 + 10.0 * share);
  gl_Position = onPage(vec2(pile.x + q.x + slip.x, pile.y - y + (q.y + slip.y) * 0.46));
  if (low >= pile.w || pile.z < 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vec2 n = spin * normal.xz;
  vN = vec3(n.x, normal.y, n.y);
  vFace = vec4(abs(normal.x) > 0.5 ? position.z + 0.5 : position.x + 0.5, normal.y > 0.5 ? position.z + 0.5 : y, pile.w, aSlab.z);
  vMood = uMoods[i];
  vLimit = form.w;
}
`;
const SLAB_FRAGMENT = /* glsl */ `
${ROOM}
float hash11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
${PAPER_EDGE}
varying vec4 vFace;
varying vec3 vN;
varying vec4 vMood;
varying float vLimit;
void main() {
  vec2 px = vec2(gl_FragCoord.x, uWindow.y * uRatio - gl_FragCoord.y) / uRatio;
  bool top = vN.y > 0.5;
  float height = top ? vFace.z : vFace.y;
  float tone = top ? 0.88 - 0.66 * dashes(vec2(vFace.x, vFace.y), vFace.w) : edges(vFace.y / 2.6, vFace.w);
  vec3 paper = vec3(0.86, 0.805, 0.690) * tone;
  float key = max(dot(normalize(vN), normalize(vec3(-0.50, 0.66, 0.56))), 0.0);
  float lit = vMood.x;
  vec3 light = vec3(0.30, 0.292, 0.258) * key * (0.45 + 0.75 * lit) + vec3(0.016, 0.028, 0.022);
  if (!top) light *= mix(0.34, 1.0, smoothstep(0.0, 70.0, vFace.y));
  /* What has been decided stands in green light, from the bottom up. */
  float settled = smoothstep(6.0, -6.0, height - vMood.y * vFace.z) * step(0.001, vMood.y);
  light = mix(light, light * vec3(0.30, 1.05, 0.62) + EMERALD * 0.30 * (0.35 + key), settled);
  /* The part above the limit is marked once somebody has checked. */
  float over = vMood.z * smoothstep(-3.0, 3.0, height - vLimit);
  light = mix(light, light * vec3(1.55, 0.86, 0.36) + vec3(0.050, 0.022, 0.002), over);
  vec3 color = paper * light + paper * EMERALD * glare(px) * 0.8;
  gl_FragColor = vec4(pow(max(color, 0.0), vec3(0.4545)), 1.0);
}
`;

const FOOT_VERTEX = /* glsl */ `
${PLACE}
attribute float aWhich;
uniform vec4 uPiles[${STACKS}];
uniform vec4 uForms[${STACKS}];
uniform vec4 uMoods[${STACKS}];
varying vec2 vUv;
varying float vLit;
void main() {
  int i = int(aWhich + 0.5);
  vec4 pile = uPiles[i];
  vUv = position.xy * 2.0;
  vLit = uMoods[i].x;
  vec2 size = vec2(pile.z * 1.75 + 40.0, uForms[i].x * 1.15 + 46.0);
  gl_Position = onPage(pile.xy + vec2(0.0, 6.0) + position.xy * size);
  if (pile.z < 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;
const FOOT_FRAGMENT = /* glsl */ `
varying vec2 vUv;
varying float vLit;
void main() {
  float r = length(vUv);
  float dark = smoothstep(1.0, 0.35, r) * 0.78;
  float rim = smoothstep(1.0, 0.55, r) * smoothstep(0.25, 0.7, r) * vLit;
  vec3 color = vec3(0.10, 0.58, 0.38) * rim * 0.42;
  gl_FragColor = vec4(color, dark * (1.0 - rim * 0.7) + rim * 0.3);
}
`;

/** Piles that belong to an element of the page, seen from the same height as the hall behind them. */
export function createStacks() {
  const own = {
    uUnit: { value: 0.004 },
    uPiles: { value: Array.from({ length: STACKS }, () => new Vector4()) },
    uForms: { value: Array.from({ length: STACKS }, () => new Vector4()) },
    uMoods: { value: Array.from({ length: STACKS }, () => new Vector4()) },
  };
  const uniforms = { ...room, ...own };
  const random = seeded(7);
  const slab = new Float32Array(STACKS * SLABS * 3);
  for (let i = 0; i < STACKS; i++)
    for (let k = 0; k < SLABS; k++) slab.set([i, k, random()], (i * SLABS + k) * 3);
  /* Drawn from the bottom to the top, so no depth is needed and the metal may stand on them. */
  const flat = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false } as const;
  const geometry = instanced(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), STACKS * SLABS);
  geometry.setAttribute('aSlab', new InstancedBufferAttribute(slab, 3));
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      ...flat,
      name: 'stacks',
      vertexShader: SLAB_VERTEX,
      fragmentShader: SLAB_FRAGMENT,
      uniforms,
    }),
  );
  const ground = instanced(new PlaneGeometry(1, 1), STACKS);
  ground.setAttribute(
    'aWhich',
    new InstancedBufferAttribute(
      Float32Array.from({ length: STACKS }, (_, i) => i),
      1,
    ),
  );
  const feet = new Mesh(
    ground,
    new ShaderMaterial({
      ...flat,
      name: 'stack-feet',
      side: 2,
      blending: NormalBlending,
      vertexShader: FOOT_VERTEX,
      fragmentShader: FOOT_FRAGMENT,
      uniforms,
    }),
  );
  feet.renderOrder = 1.4;
  mesh.renderOrder = 1.5;
  mesh.frustumCulled = feet.frustumCulled = false;
  return { mesh, feet, uniforms: own };
}
