import {
  AdditiveBlending,
  CustomBlending,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
} from 'three';
import { seeded } from '@/lib/math';
import { linear } from '@/stage/metal/studioUniforms';

/** Places in the page that stay quiet, because words stand in front of them. */
export const CALM_PLACES = 4;
/** The network repeats after this many units, far beyond what a window shows. Scrolling through it never ends. */
export const PERIOD = 12;

/** Values that everything in the network shares. */
export function createAir() {
  return {
    uTime: { value: 0 },
    /** How far the page has been scrolled, in units of the plane z = 0. */
    uRise: { value: 0 },
    /** Half of the window's width on that plane. */
    uWide: { value: 2.7 },
    /** Window in CSS pixels. */
    uWindow: { value: new Vector2(1440, 900) },
    uHeart: { value: new Vector3() },
    uHeartLight: { value: 0 },
    /** Light that does not come from the heart. */
    uAmbient: { value: 0 },
    uAmount: { value: 0 },
    /** Middle and half size of the quiet places, in window coordinates from -1 to 1. */
    uCalm: { value: Array.from({ length: CALM_PLACES }, () => new Vector4(0, 9, 0, 0)) },
    uDeep: { value: linear('#4a22e6') },
    uBright: { value: linear('#b9a0ff') },
  } satisfies Record<string, IUniform>;
}
export type Air = ReturnType<typeof createAir>;

const AIR = /* glsl */ `
uniform float uTime;
uniform float uRise;
uniform float uWide;
uniform vec2 uWindow;
uniform vec3 uHeart;
uniform float uHeartLight;
uniform float uAmbient;
uniform float uAmount;
uniform vec4 uCalm[${CALM_PLACES}];

/* The copy of a repeating thing that is closest to the window. */
float carried(float y) { return uRise - ${PERIOD.toFixed(1)} * floor((y + uRise) / ${PERIOD.toFixed(1)} + 0.5); }
/* Things further away spread wider, so the window is filled at every depth. */
vec3 spread(vec3 p) { return vec3(p.x * uWide * (8.0 - p.z) * 0.125, p.yz); }
/* How far out of focus something is, in CSS pixels. Sharp around the plane of the page. */
float blurAt(float far) {
  float off = (far - 8.0) / far;
  return (off > 0.0 ? off * 5.0 : off * -30.0) * uWindow.y / 900.0;
}
float hushed(vec2 at) {
  float quiet = 1.0;
  for (int i = 0; i < ${CALM_PLACES}; i++) {
    vec2 q = max(abs(at - uCalm[i].xy) - uCalm[i].zw, 0.0) * vec2(uWindow.x / uWindow.y, 1.0);
    quiet = min(quiet, smoothstep(-0.02, 0.34, length(q)));
  }
  return mix(0.10, 1.0, quiet);
}
/* Fog behind the page, and the light of the heart that reaches this far. */
float lightAt(vec3 p, float far) {
  vec3 way = p - uHeart;
  return (uAmbient + uHeartLight / (1.0 + dot(way, way) * 0.42)) * exp(-max(far - 8.0, 0.0) * 0.15) * smoothstep(1.6, 3.4, far);
}
`;

const VERTEX = /* glsl */ `
attribute vec3 aP0;
attribute vec3 aP1;
attribute vec3 aP2;
attribute vec3 aP3;
attribute vec4 aForm;   /* x radius, y how much it tapers, z seed, w brightness */
attribute vec4 aLife;   /* x how much of it has grown, y place of a signal on it, z lit, w height that decides which copy is shown */
${AIR}
varying vec3 vLight;    /* x body, y signal, z lit */
varying vec2 vCross;
varying float vSoft;

void main() {
  float t = position.x;
  vec3 a = aP0, b = aP1, c = aP2, d = aP3;
  #ifdef REPEATS
    float up = carried(aLife.w);
    a = spread(a); b = spread(b); c = spread(c); d = spread(d);
    a.y += up; b.y += up; c.y += up; d.y += up;
  #endif
  float e = 1.0 - t;
  vec3 p = e * e * e * a + 3.0 * e * e * t * b + 3.0 * e * t * t * c + t * t * t * d;
  vec3 along = 3.0 * (e * e * (b - a) + 2.0 * e * t * (c - b) + t * t * (d - c));
  /* Grown, not drawn: no fibre is a clean curve. */
  float loose = t * e * 4.0;
  p.y += (sin(t * 11.0 + aForm.z * 50.0) * 0.030 + sin(uTime * 0.33 + aForm.z * 30.0 + t * 4.0) * 0.025) * loose;
  p.x += sin(t * 8.0 + aForm.z * 90.0) * 0.024 * loose;

  vec4 here = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec4 next = projectionMatrix * viewMatrix * vec4(p + normalize(along + 1e-5) * 0.03, 1.0);
  vec2 at = here.xy / here.w;
  vec2 way = (next.xy / next.w - at) * uWindow;
  way = length(way) > 1e-5 ? normalize(way) : vec2(1.0, 0.0);
  float far = here.w;

  float radius = aForm.x * (1.0 - aForm.y * t) * uWindow.y * 2.352 / far;
  float soft = blurAt(far);
  float wide = max(radius, 0.55) + soft + 0.6;
  /* The same light on a wider strip is weaker light. */
  float thin = clamp(radius / wide, 0.0, 1.0);

  float grown = smoothstep(0.0, 0.10, aLife.x * 1.10 - t);
  float light = lightAt(p, far);
  float place = aLife.y;
  #ifdef REPEATS
    /* One fibre in three carries something. Each has its own time. */
    place = fract(uTime * (0.045 + 0.05 * fract(aForm.z * 7.0)) + aForm.z) * 2.4 - 0.7;
    if (fract(aForm.z * 13.0) > 0.34) place = -9.0;
  #endif
  float behind = place - t;
  float signal = behind > 0.0 ? exp(-behind * 11.0) : exp(-behind * behind * 5200.0);
  float quiet = hushed(at);
  vLight = vec3(
    thin * aForm.w * light * (1.0 - 0.5 * aForm.y * t),
    signal * pow(thin, 0.6) * (light * 2.2 + aLife.z * 0.5) * step(-0.5, place),
    thin * aLife.z * exp(-max(far - 8.0, 0.0) * 0.10)
  ) * grown * quiet * uAmount;
  vCross = vec2(position.y, 0.0);
  vSoft = clamp(soft / wide, 0.0, 1.0);
  gl_Position = here;
  gl_Position.xy += vec2(-way.y, way.x) * position.y * wide * 2.0 / uWindow * here.w;
}
`;
const FRAGMENT = /* glsl */ `
uniform vec3 uDeep;
uniform vec3 uBright;
varying vec3 vLight;
varying vec2 vCross;
varying float vSoft;
void main() {
  float x = vCross.x * vCross.x;
  float body = mix(1.0 - x, (1.0 - x) * (1.0 - x), vSoft);
  vec3 c = mix(uDeep, uBright, clamp(vLight.x * 0.9, 0.0, 0.8)) * vLight.x;
  c += mix(uBright, vec3(0.97, 0.94, 1.0), 0.6) * (vLight.y + vLight.z);
  gl_FragColor = vec4(c * body, 1.0);
  #include <colorspace_fragment>
}
`;

/** Fibres with real width and depth: sharp where the page is, soft streaks close to the visitor. One draw call. */
export function createFibres(air: Air, count: number, segments: number, repeats: boolean) {
  const geometry = new InstancedBufferGeometry();
  const strip: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= segments; i++) {
    strip.push(i / segments, -1, 0, i / segments, 1, 0);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(strip, 3));
  geometry.setIndex(index);
  const own = (size: number): InstancedBufferAttribute => {
    const attribute = new InstancedBufferAttribute(new Float32Array(count * size), size);
    if (!repeats) attribute.setUsage(DynamicDrawUsage);
    return attribute;
  };
  const points = [own(3), own(3), own(3), own(3)] as const;
  const form = own(4);
  const life = own(4);
  points.forEach((attribute, i) => geometry.setAttribute(`aP${i}`, attribute));
  geometry.setAttribute('aForm', form);
  geometry.setAttribute('aLife', life);
  geometry.instanceCount = repeats ? count : 0;
  const material = new ShaderMaterial({
    name: repeats ? 'network' : 'fibres',
    defines: repeats ? { REPEATS: '' } : {},
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { ...air },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    points,
    form,
    life,
    /** Send what has changed to the card. */
    commit(used: number): void {
      geometry.instanceCount = used;
      for (const attribute of [...points, form, life]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, used * attribute.itemSize);
        attribute.needsUpdate = true;
      }
    },
    dispose(): void {
      geometry.dispose();
      material.dispose();
    },
  };
}
export type Fibres = ReturnType<typeof createFibres>;

const BEAD_VERTEX = /* glsl */ `
attribute vec3 aAt;
attribute vec3 aLook;   /* x radius, y seed, z brightness */
${AIR}
varying vec2 vUv;
varying vec3 vToHeart;
varying float vLight;
varying float vSoft;
varying float vCover;
void main() {
  vec3 p = spread(aAt);
  p.y += carried(aAt.y);
  vec4 middle = viewMatrix * vec4(p, 1.0);
  float far = -middle.z;
  float radius = aLook.x * uWindow.y * 2.352 / far;
  float soft = blurAt(far);
  float whole = radius + soft + 1.0;
  vUv = position.xy * whole / max(radius, 0.4);
  vSoft = (soft + 0.8) / max(radius, 0.4);
  /* A small thing far out of focus covers nothing any more. */
  vCover = clamp(pow(radius / (radius + soft), 1.3), 0.0, 1.0) * smoothstep(1.6, 3.4, far) * exp(-max(far - 8.0, 0.0) * 0.11);
  vec4 at = projectionMatrix * middle;
  vLight = lightAt(p, far) * aLook.z * hushed(at.xy / at.w);
  vCover *= uAmount * mix(0.25, 1.0, hushed(at.xy / at.w));
  vToHeart = normalize(uHeart - p + vec3(0.0, 0.0, 0.4));
  gl_Position = at;
  gl_Position.xy += position.xy * whole * 2.0 / uWindow * at.w;
}
`;
/* A polished bead, worked out per pixel. It reflects one softbox above and the light of the heart. */
const BEAD_FRAGMENT = /* glsl */ `
uniform vec3 uDeep;
uniform vec3 uBright;
varying vec2 vUv;
varying vec3 vToHeart;
varying float vLight;
varying float vSoft;
varying float vCover;
void main() {
  float d = length(vUv);
  float cover = 1.0 - smoothstep(1.0 - min(vSoft, 1.0) * 0.6, 1.0 + vSoft, d);
  float inside = min(d, 1.0);
  vec3 n = normalize(vec3(vUv / max(d, 1e-4) * inside, sqrt(max(1.0 - inside * inside, 0.0)) + 0.02));
  vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
  float box = smoothstep(0.55, 0.85, dot(r, normalize(vec3(-0.45, 0.80, 0.42))));
  float sky = smoothstep(-0.1, 1.0, r.y);
  float heart = max(dot(r, vToHeart), 0.0);
  float rim = pow(1.0 - n.z, 3.0);
  vec3 c = vec3(0.020, 0.016, 0.036) + vec3(0.20, 0.19, 0.24) * sky * sky * 0.5 + vec3(0.75, 0.74, 0.80) * box * 0.55;
  c *= 0.18 + min(vLight, 1.0);
  c += uBright * pow(heart, 5.0) * vLight * 1.9 + uDeep * (rim * 1.6 + 0.10) * vLight;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  float a = cover * vCover;
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}
`;

/**
 * The network of the whole page. Bodies at different depths, each tied to its neighbours, and branches that end in
 * the dark. It is planned once with fixed numbers, so it is the same at every visit.
 */
export function createNetwork(air: Air, bodies: number) {
  const random = seeded(2024);
  interface Body {
    at: Vector3;
    size: number;
    hub: boolean;
    ties: number;
  }
  const list: Body[] = [];
  /* Compared where they are seen: something twice as far away may stand twice as close. */
  const apart = (a: Vector3, b: Vector3): number => {
    let dy = Math.abs(a.y - b.y);
    dy = Math.min(dy, PERIOD - dy);
    const wide = 2.7 * (8 - (a.z + b.z) / 2) * 0.125;
    return Math.hypot((a.x - b.x) * wide, dy, (a.z - b.z) * 0.62);
  };
  for (let tries = 0; list.length < bodies && tries < bodies * 60; tries++) {
    const share = list.length / bodies;
    /* A few close to the visitor and only at the sides, most of them behind the page. */
    const near = share < 0.1;
    const z = near ? 1.2 + random() * 2.2 : share < 0.42 ? -0.6 - random() * 3 : -3.6 - random() * 7.4;
    const x = near ? (0.62 + random() * 0.5) * (random() < 0.5 ? -1 : 1) : (random() * 2 - 1) * 1.12;
    const at = new Vector3(x, random() * PERIOD, z);
    if (list.some((other) => apart(at, other.at) < 1.05)) continue;
    const hub = random() < 0.3;
    list.push({ at, hub, ties: 0, size: (hub ? 0.052 : 0.026) * (0.8 + random() * 0.5) });
  }

  const drawn: {
    p: [Vector3, Vector3, Vector3, Vector3];
    form: [number, number, number, number];
    y: number;
  }[] = [];
  const bend = (scale: number): Vector3 =>
    new Vector3((random() - 0.5) * 0.36, random() - 0.5, (random() - 0.5) * 1.1).multiplyScalar(scale);
  /** The nearest copy of `to` as seen from `from`. */
  const beside = (from: Vector3, to: Vector3): Vector3 => {
    const copy = to.clone();
    if (copy.y - from.y > PERIOD / 2) copy.y -= PERIOD;
    if (from.y - copy.y > PERIOD / 2) copy.y += PERIOD;
    return copy;
  };
  const tied = new Set<string>();
  list.forEach((body, i) => {
    const others = list
      .map((other, j) => ({ other, j, gap: apart(body.at, other.at) }))
      .filter(({ j }) => j !== i)
      .sort((a, b) => a.gap - b.gap);
    for (const { other, j, gap } of others.slice(0, body.hub ? 4 : 2)) {
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      if (tied.has(key) || other.ties > 5 || gap > 4.2) continue;
      tied.add(key);
      body.ties++;
      other.ties++;
      const from = body.at;
      const to = beside(from, other.at);
      drawn.push({
        p: [
          from.clone(),
          from
            .clone()
            .lerp(to, 0.32)
            .add(bend(gap * 0.36)),
          from
            .clone()
            .lerp(to, 0.68)
            .add(bend(gap * 0.36)),
          to,
        ],
        form: [0.0052 + random() * 0.004, 0, random(), 0.8 + random() * 0.6],
        y: (from.y + to.y) / 2,
      });
    }
    /* Branches that lead nowhere, thinner towards the end. */
    const branches = body.hub ? 5 : 2;
    for (let k = 0; k < branches; k++) {
      const angle = ((k + random() * 0.8) / branches) * Math.PI * 2;
      const reach = (body.hub ? 1 : 0.55) * (0.5 + random() * 0.8);
      const out = new Vector3(
        Math.cos(angle) * reach * 0.36,
        Math.sin(angle) * reach,
        (random() - 0.5) * reach * 1.4,
      );
      drawn.push({
        p: [
          body.at.clone(),
          body.at
            .clone()
            .addScaledVector(out, 0.34)
            .add(bend(reach * 0.2)),
          body.at
            .clone()
            .addScaledVector(out, 0.7)
            .add(bend(reach * 0.4)),
          body.at.clone().add(out),
        ],
        form: [body.hub ? 0.009 : 0.006, 0.92, random(), 0.9],
        y: body.at.y,
      });
    }
  });

  const fibres = createFibres(air, drawn.length, 18, true);
  drawn.forEach(({ p, form, y }, i) => {
    p.forEach((point, k) => fibres.points[k]!.setXYZ(i, point.x, point.y, point.z));
    fibres.form.setXYZW(i, ...form);
    fibres.life.setXYZW(i, 1, -9, 0, y);
  });

  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  /* From the back to the front, because each covers what is behind it. */
  const sorted = [...list].sort((a, b) => a.at.z - b.at.z);
  geometry.setAttribute(
    'aAt',
    new InstancedBufferAttribute(new Float32Array(sorted.flatMap(({ at }) => at.toArray())), 3),
  );
  geometry.setAttribute(
    'aLook',
    new InstancedBufferAttribute(new Float32Array(sorted.flatMap(({ size }) => [size, random(), 1])), 3),
  );
  geometry.instanceCount = sorted.length;
  const material = new ShaderMaterial({
    name: 'bodies',
    vertexShader: BEAD_VERTEX,
    fragmentShader: BEAD_FRAGMENT,
    uniforms: { ...air },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
  const beads = new Mesh(geometry, material);
  beads.frustumCulled = false;
  beads.renderOrder = 3;
  return {
    fibres: fibres.mesh,
    beads,
    dispose(): void {
      fibres.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
