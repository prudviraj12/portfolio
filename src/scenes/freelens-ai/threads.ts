import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  LineSegments,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  Vector4,
} from 'three';
import { seeded } from '@/lib/math';
import { linear } from '@/stage/metal/studioUniforms';

/** How many places in the page the light can reach at once. */
export const SLOTS = 8;

const VERTEX = /* glsl */ `
attribute vec4 aSeed;
attribute vec2 aAlong;      /* place on the thread, and which slot it belongs to (-1: stays at home) */
uniform vec3 uCentre;
uniform float uSize;
uniform float uTime;
uniform float uOpen;        /* 0 a closed ball, 1 every thread has arrived */
uniform vec4 uTarget[${SLOTS}];  /* xy place, z 1 for the way around text, w half the height of what is there */
uniform vec4 uState[${SLOTS}];   /* x lit, y pulse going out, z pulse coming in, w there at all */
uniform float uStir;        /* how busy the middle is */
uniform vec3 uDeep;
uniform vec3 uBright;
varying vec3 vColor;

/* A thread that has nothing to do winds around the middle, each on its own path. */
vec3 wound(float t, vec4 s) {
  float a = t * 6.2832 * (1.0 + floor(s.x * 2.0)) + s.y * 6.2832;
  float b = t * 6.2832 * (1.0 + floor(s.z * 2.0)) * 0.5 + s.w * 6.2832 + uTime * (0.10 + 0.16 * s.x) * (s.y > 0.5 ? 1.0 : -1.0);
  float r = 0.24 + 0.76 * pow(s.w, 0.6) * (0.78 + 0.22 * sin(a * 1.7 + s.z * 9.0 + uTime * 0.5));
  vec3 p = vec3(cos(a) * sin(b), cos(b), sin(a) * sin(b)) * r;
  float tilt = s.z * 6.2832;
  p.xy = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * p.xy;
  return p;
}
void main() {
  float t = aAlong.x;
  vec3 home = uCentre + wound(t, aSeed) * uSize;
  vec3 p = home;
  float glow = 0.0125 + 0.010 * uStir;
  float white = 0.0;
  int slot = int(aAlong.y + 0.5);
  if (aAlong.y >= 0.0 && uState[slot].w > 0.0) {
    vec4 target = uTarget[slot];
    vec4 state = uState[slot];
    /* The end feels its way over the whole height of what it has found. */
    vec3 end = vec3(target.xy, 0.0) + vec3(0.0, (aSeed.y - 0.5) * 2.0 * target.w, 0.0);
    vec3 way = end - uCentre;
    float far = length(way);
    vec3 start = uCentre + wound(0.35 * t, aSeed) * uSize * 0.8;
    float bow = (aSeed.x - 0.5) * 0.34 * far;
    vec3 across = normalize(vec3(-way.y, way.x, 0.0) + 1e-4);
    vec3 a = uCentre + way * 0.34 + across * bow + vec3(0.0, 0.0, (aSeed.z - 0.5) * 1.1);
    vec3 b = vec3(mix(uCentre.x, end.x, 0.72), end.y + (aSeed.w - 0.5) * 0.12, (aSeed.z - 0.5) * 0.3);
    float e = 1.0 - t;
    vec3 reach = e * e * e * start + 3.0 * e * e * t * a + 3.0 * e * t * t * b + t * t * t * end;
    /* Never quite still, and slightly irregular like drawn glass. */
    reach += across * sin(t * 17.0 + aSeed.w * 40.0) * 0.006 * far * t * e * 4.0;
    reach.y += sin(uTime * 0.4 + aSeed.x * 20.0 + t * 3.0) * 0.012 * t * e * 4.0;
    if (target.z > 0.5) {
      /* In one column the text is in the way: out to the margin first, then down beside it. */
      end.x -= aSeed.z * 0.045;
      reach = vec3(mix(start.x, end.x, smoothstep(0.0, 0.34, t)), mix(start.y, end.y, smoothstep(0.24, 1.0, t)), start.z * e);
      reach.x += sin(t * 9.0 + aSeed.w * 6.0 + uTime * 0.3) * 0.012 * t;
    }
    float open = smoothstep(0.0, 1.0, clamp(uOpen * state.w * 1.7 - aSeed.w * 0.7, 0.0, 1.0));
    /* It grows from the middle outwards. */
    float grown = smoothstep(0.0, 0.12, open * 1.12 - t);
    p = mix(home, reach, smoothstep(0.0, 0.25, open));
    float pulse = exp(-pow((t - state.y * 1.25 + 0.12 + aSeed.x * 0.1) * 9.0, 2.0)) * step(0.001, state.y) * step(state.y, 0.999);
    float back = exp(-pow((1.0 - t - state.z * 1.25 + 0.12 + aSeed.y * 0.1) * 9.0, 2.0)) * step(0.001, state.z) * step(state.z, 0.999);
    float body = mix(0.026, 0.20, state.x) * (0.45 + 0.55 * t) * (target.z > 0.5 ? 0.3 : 1.0);
    glow = mix(glow, body * grown, smoothstep(0.0, 0.25, open));
    glow += (pulse + back) * 0.55 * grown;
    white = clamp(state.x * 0.35 + (pulse + back) * 0.8, 0.0, 1.0);
  } else glow *= 0.4 + 2.4 * aSeed.x * aSeed.x * aSeed.x;
  vec4 view = viewMatrix * vec4(p, 1.0);
  /* What is behind the middle is dimmer. */
  glow *= clamp(1.0 + (p.z - uCentre.z) / max(uSize, 0.001) * 0.45, 0.35, 1.6);
  vColor = mix(mix(uDeep, uBright, aSeed.z * 0.6), vec3(0.95, 0.90, 1.0), white) * glow;
  gl_Position = projectionMatrix * view;
}
`;
const FRAGMENT = /* glsl */ `
varying vec3 vColor;
uniform float uAmount;
void main() {
  gl_FragColor = vec4(vColor * uAmount, 1.0);
  #include <colorspace_fragment>
}
`;

/** Threads as thin as a pixel. Hundreds of them together are what glows. */
export function createThreads(count: number, points: number) {
  const random = seeded(77);
  const seeds = new Float32Array(count * points * 4);
  const along = new Float32Array(count * points * 2);
  const index = new Uint32Array(count * (points - 1) * 2);
  let k = 0;
  for (let i = 0; i < count; i++) {
    const seed = [random(), random(), random(), random()];
    const slot = random() < 0.62 ? i % SLOTS : -1;
    for (let j = 0; j < points; j++) {
      seeds.set(seed, (i * points + j) * 4);
      along.set([j / (points - 1), slot], (i * points + j) * 2);
      if (j) {
        index[k++] = i * points + j - 1;
        index[k++] = i * points + j;
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * points * 3), 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, 4));
  geometry.setAttribute('aAlong', new BufferAttribute(along, 2));
  geometry.setIndex(new BufferAttribute(index, 1));
  const slots = (): Vector4[] => Array.from({ length: SLOTS }, () => new Vector4());
  const material = new ShaderMaterial({
    name: 'threads',
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uCentre: { value: new Vector3() },
      uSize: { value: 0.4 },
      uTime: { value: 0 },
      uOpen: { value: 0 },
      uStir: { value: 0 },
      uAmount: { value: 0 },
      uTarget: { value: slots() },
      uState: { value: slots() },
      uDeep: { value: linear('#5a2bff') },
      uBright: { value: linear('#b79bff') },
    },
  });
  const threads = new LineSegments(geometry, material);
  threads.frustumCulled = false;
  threads.renderOrder = 6;
  return { threads, material, geometry };
}

/** The light at the very middle. */
export function createHeart() {
  const material = new ShaderMaterial({
    name: 'heart-of-light',
    vertexShader:
      'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uAmount;
      uniform float uStir;
      float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        float d = length(vUv);
        float edge = smoothstep(1.0, 0.2, d);
        vec3 c = vec3(0.86, 0.78, 1.0) * exp(-d * d * 210.0) * 0.9;
        c += vec3(0.28, 0.12, 1.0) * exp(-d * d * 26.0) * (0.34 + 0.4 * uStir);
        c += vec3(0.10, 0.035, 0.42) * exp(-d * 3.2) * edge * (0.42 + 0.3 * uStir);
        gl_FragColor = vec4(c * uAmount, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (grain(gl_FragCoord.xy) - 0.5) / 255.0 * edge;
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
    uniforms: { uAmount: { value: 0 }, uStir: { value: 0 } },
  });
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.renderOrder = 5;
  return mesh;
}
