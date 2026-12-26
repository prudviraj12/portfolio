import {
  BAY,
  BOTTOM,
  LAMP_GAP,
  LAMPS,
  LEVELLING,
  SLOPE,
  WATER,
} from '@/features/projects/coaltrack-ai/drift';
import { NOISE } from './noise';
import { PART, RADIUS, ROCK, SPRING } from './geometry';

const f = (value: number): string => (Number.isInteger(value) ? value.toFixed(1) : String(value));

/** Where the lamps hang: under the roof, a little to the right. */
export const LAMP_AT = { x: 0.86, y: 2.98 } as const;
/** The cables end at this arch. */
export const LAST_CABLE = 18;

/**
 * Everything in the drift is built straight, in its own metres: x to the right, y up from the floor, z backwards, so that
 * `-z` is the distance walked. Light is computed there too. Only the last step bends and tilts it into the mountain.
 */
export const PLACE = /* glsl */ `
precision highp float;
${NOISE}
uniform mat4 uEye;              /* projection and view */
uniform vec3 uFrom;             /* eye, in the drift's own metres */
uniform vec3 uLamps[${LAMPS}];
uniform vec3 uAim;              /* where the visitor's lamp points */
uniform float uHelmet;
uniform vec3 uHaze;
uniform float uThick;
uniform float uMirror;          /* 1 while the reflection in the water is drawn */
uniform float uTime;

#define BAY ${f(BAY)}
#define GAP ${f(LAMP_GAP)}
#define SPRING ${f(SPRING)}
#define RADIUS ${f(RADIUS)}
#define ROCK ${f(ROCK)}
#define WATER_Y ${f(WATER - BOTTOM)}

float fallAt(float s) {
  float t = sat((s - ${f(LEVELLING[0])}) / ${f(LEVELLING[1] - LEVELLING[0])});
  return ${f(SLOPE)} * (min(s, ${f(LEVELLING[0])}) + ${f(LEVELLING[1] - LEVELLING[0])} * (t - t * t * 0.5));
}
vec3 bent(vec3 p) {
  float s = -p.z;
  return vec3(p.x + 2.2 * sin(s * 0.075 + 0.3), p.y - fallAt(s), p.z);
}
/* Position on the window. In the mirror everything stands upside down below the water. */
vec4 seen(vec3 world) {
  if (uMirror > 0.5) world.y = 2.0 * WATER_Y - world.y;
  return uEye * vec4(world, 1.0);
}
/* Not every arch still stands. In the middle of the way every second one is missing. */
float stands(float m) { return m > 16.5 && m < 24.5 && mod(m, 2.0) > 0.5 ? 0.0 : 1.0; }
`;

/** Lamps, the visitor's lamp, shadows of the arches, and haze. */
export const LIGHT = /* glsl */ `
/* Distance from the middle of the section. Rock lies outside of the arches, so a ray that passes an arch too far out is cut. */
float reach(vec2 p) { return p.y > SPRING ? length(p - vec2(0.0, SPRING)) : abs(p.x); }
float archShadow(vec3 at, vec3 lamp) {
  float s = -at.z, l = -lamp.z;
  float m = l > s ? ceil(s / BAY - 0.02) : floor(s / BAY + 0.02);
  float t = (m * BAY - s) / (abs(l - s) < 0.01 ? 0.01 : l - s);
  if (t <= 0.0 || t >= 1.0) return 1.0;
  float soft = 0.02 + 0.10 * t;
  return mix(1.0, smoothstep(RADIUS + soft, RADIUS - soft, reach(mix(at.xy, lamp.xy, t))), stands(m) * 0.9);
}
/* rgb is the light that falls on a surface, shine is what a smooth one throws back. */
vec3 lit(vec3 at, vec3 n, vec3 eye, float gloss, float shadows, out vec3 shine) {
  vec3 sum = vec3(0.0);
  shine = vec3(0.0);
  float near = floor(-at.z / GAP);
  for (int i = -1; i <= 1; i++) {
    float k = near + float(i);
    if (k < 0.0 || k > ${f(LAMPS - 1)}) continue;
    vec3 lamp = vec3(${f(LAMP_AT.x)}, ${f(LAMP_AT.y)}, -(k + 0.5) * GAP);
    vec3 to = lamp - at;
    float d2 = dot(to, to);
    float w = sat(1.0 - d2 / 70.0);
    vec3 l = to * inversesqrt(d2);
    vec3 c = uLamps[int(k)] * (w * w / (0.30 + d2));
    if (shadows > 0.5) c *= archShadow(at, lamp);
    sum += c * sat(dot(n, l) * 0.88 + 0.12);
    shine += c * pow(sat(dot(n, normalize(l + eye))), gloss);
  }
  /* The lamp on the head. */
  vec3 from = uFrom + vec3(0.0, 0.12, 0.0) - at;
  float d2 = dot(from, from);
  vec3 l = from * inversesqrt(d2);
  float cone = dot(-l, uAim);
  float beam = uHelmet * (smoothstep(0.80, 0.985, cone) + 0.10 * smoothstep(0.2, 0.9, cone)) / (1.6 + d2 * 0.34);
  vec3 c = vec3(1.0, 0.78, 0.50) * beam;
  sum += c * sat(dot(n, l) * 0.92 + 0.08);
  shine += c * pow(sat(dot(n, normalize(l + eye))), gloss);
  return sum;
}
/* The air is never clean. Far away everything turns into the light of the lamps. */
vec3 air(vec3 color, vec3 at) {
  float d = distance(at, uFrom);
  float s = -at.z / GAP - 0.5;
  float k = clamp(s, 0.0, ${f(LAMPS - 1)});
  vec3 around = mix(uLamps[int(floor(k))], uLamps[int(min(ceil(k), ${f(LAMPS - 1)}))], fract(k));
  float amount = 1.0 - exp(-pow(d * uThick, 1.35));
  return mix(color, uHaze * (0.25 + dot(around, vec3(0.45))) * mix(vec3(1.0), around / max(around.r, 0.05), 0.65), amount);
}
/* Beds of rock from Level 4 down to the water. y grows downwards. */
float beds(float s, float a, float y) {
  return y + 1.5 * (noise(vec2(s * 0.07, 3.0)) - 0.5) + 0.32 * noise(vec2(s * 0.42, a * 0.4 + 9.0));
}
vec3 strata(float y, float s, out float coal) {
  coal = smoothstep(0.10, 0.0, abs(y - 3.9) - 0.78) + smoothstep(0.05, 0.0, abs(y - 9.6) - 0.22);
  vec4 fine = noise4(vec2(s * 0.22, y * 4.6));
  vec3 c = mix(vec3(0.250, 0.165, 0.095), vec3(0.150, 0.135, 0.125), smoothstep(1.6, 2.4, y));
  c = mix(c, vec3(0.320, 0.215, 0.120), smoothstep(5.4, 6.0, y));
  c = mix(c, vec3(0.120, 0.115, 0.120), smoothstep(9.0, 10.4, y));
  c *= 0.52 + 0.95 * fine.r;
  /* Thin partings between the beds. */
  c *= 1.0 - 0.45 * smoothstep(0.76, 0.86, fine.g);
  return mix(c, vec3(0.020, 0.020, 0.023), sat(coal));
}
`;

/** Broken rock, the same everywhere and without a seam: a picture of its slopes, its height and its colour. */
export const HEIGHT = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uZero;
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float tiled(vec2 p, float period) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 a = mod(i, period), b = mod(i + 1.0, period);
  return mix(mix(h21(a), h21(vec2(b.x, a.y)), f.x), mix(h21(vec2(a.x, b.y)), h21(b), f.x), f.y);
}
/* Blasted rock breaks into flat faces, each with its own tilt. */
float faces(vec2 p, float period, float steep) {
  vec2 i = floor(p), f = fract(p);
  float best = 9.0;
  vec2 away = vec2(0.0), who = vec2(0.0);
  for (int y = -1 + int(uZero); y <= 1; y++)
    for (int x = -1 + int(uZero); x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 cell = mod(i + g, period);
      vec2 d = g + h22(cell) - f;
      float l = dot(d, d);
      if (l < best) { best = l; away = d; who = cell; }
    }
  return dot(h22(who + 41.0) - 0.5, away) * steep + h21(who + 7.0) * 0.55;
}
void main() {
  vec2 uv = vUv + 0.012 * vec2(tiled(vUv * 9.0, 9.0), tiled(vUv * 9.0 + 4.0, 9.0));
  float big = faces(uv * vec2(5.0, 7.0), 35.0, 1.5);
  float small = faces(uv * vec2(14.0, 17.0), 238.0, 1.3);
  float grain = 0.5 * tiled(vUv * 24.0, 24.0) + 0.3 * tiled(vUv * 61.0, 61.0) + 0.2 * tiled(vUv * 150.0, 150.0);
  float height = big * 0.62 + small * 0.26 + grain * 0.20;
  float colour = 0.55 * tiled(vUv * 6.0 + 2.0, 6.0) + 0.45 * tiled(vUv * 31.0, 31.0);
  gl_FragColor = vec4(height, colour, 0.0, 1.0);
}
`;

export const SLOPES = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uHeight;
uniform float uTexel;
void main() {
  vec4 here = texture2D(uHeight, vUv);
  float x = texture2D(uHeight, vUv + vec2(uTexel, 0.0)).r - texture2D(uHeight, vUv - vec2(uTexel, 0.0)).r;
  float y = texture2D(uHeight, vUv + vec2(0.0, uTexel)).r - texture2D(uHeight, vUv - vec2(0.0, uTexel)).r;
  vec2 slope = clamp(vec2(x, y) * 9.0, -1.0, 1.0);
  gl_FragColor = vec4(slope * 0.5 + 0.5, here.r, here.g);
}
`;

const SHELL_FORM = /* glsl */ `
/* The section runs from the lower left over the roof to the lower right, and back along the floor. */
#define LEG ${f(SPRING)}
#define ROOF ${f(ROCK * Math.PI)}
#define WALL (LEG * 2.0 + ROOF)
#define AROUND (WALL + ROCK * 2.0)
vec4 section(float a) {
  if (a < LEG) return vec4(-ROCK, a, 1.0, 0.0);
  if (a < LEG + ROOF) {
    float w = 3.14159265 - (a - LEG) / ROCK;
    return vec4(cos(w) * ROCK, SPRING + sin(w) * ROCK, -cos(w), -sin(w));
  }
  if (a < WALL) return vec4(ROCK, WALL - a, -1.0, 0.0);
  return vec4(ROCK - (a - WALL), 0.0, 0.0, 1.0);
}
vec3 shell(float a, float s) {
  vec4 q = section(a);
  if (a > WALL) {
    float gutter = smoothstep(1.35, 1.75, abs(q.x)) * smoothstep(2.4, 2.1, abs(q.x));
    return vec3(q.x, 0.07 * (noise(vec2(a * 1.9, s * 1.7)) - 0.5) - 0.13 * gutter, -s);
  }
  float wild = 0.55 + 0.75 * smoothstep(21.0, 25.0, s);
  float d = (noise(vec2(a * 0.55, s * 0.5)) - 0.80) * 0.62 + (noise(vec2(a * 1.7, s * 1.5)) - 0.5) * 0.24;
  return vec3(q.xy + q.zw * d * wild * smoothstep(0.0, 0.35, min(a, WALL - a) + 0.12), -s);
}
`;

export const SHELL_VERTEX = /* glsl */ `
${PLACE}
${SHELL_FORM}
uniform float uFirst;
varying vec3 vAt;
varying vec3 vN;
varying vec3 vT;
varying float vA;
void main() {
  float s = (uFirst + float(gl_InstanceID)) * BAY + position.z;
  /* Corners need points of their own, so the net is a little denser around them. */
  float a = position.x * AROUND;
  vec3 p = shell(a, s);
  vec3 along = shell(a, s + 0.12) - p;
  vec3 round_ = shell(min(a + 0.12, AROUND), s) - shell(max(a - 0.001, 0.0), s);
  vT = normalize(round_);
  vN = normalize(cross(round_, along));
  vAt = p;
  vA = a;
  gl_Position = seen(bent(p));
}
`;

export const SHELL_FRAGMENT = /* glsl */ `
${PLACE}
${LIGHT}
${SHELL_FORM}
uniform sampler2D uRock;
varying vec3 vAt;
varying vec3 vN;
varying vec3 vT;
varying float vA;
void main() {
  float s = -vAt.z;
  vec3 world = bent(vAt);
  if (uMirror > 0.5 && world.y < WATER_Y - 0.02) discard;
  bool ground = vA > WALL;
  vec2 uv = vec2(vA, s) * (ground ? 0.95 : 0.36);
  vec4 near = texture2D(uRock, uv);
  vec4 fine = texture2D(uRock, uv.yx * 2.9 + 0.37);
  vec2 slope = (near.xy - 0.5) * 2.0 + (fine.xy - 0.5) * 0.9;

  float deep = -world.y;
  float y = beds(s, vA, deep);
  float coal;
  vec3 color = strata(y, s, coal);
  color *= 0.45 + 1.1 * near.w;
  /* Between the pieces it is dark. */
  float pit = smoothstep(0.18, 0.62, near.z);
  color *= mix(0.42, 1.12, pit);
  float wet = sat(smoothstep(0.50, 0.72, noise(vec2(vA * 0.7, s * 0.24) + 5.0)) + 0.9 * smoothstep(24.0, 36.0, s));
  float rough = 1.0;
  if (ground) {
    float trodden = smoothstep(1.2, 0.2, abs(vAt.x));
    color = mix(vec3(0.062, 0.052, 0.044), vec3(0.030, 0.027, 0.025), near.w) * (0.55 + 0.7 * pit);
    slope *= mix(1.0, 0.62, trodden);
    wet = sat(smoothstep(1.35, 1.75, abs(vAt.x)) + smoothstep(33.0, 39.0, s) + 0.6 * smoothstep(0.62, 0.80, noise(vec2(vAt.x * 0.9, s * 0.6))));
    coal = 0.0;
  }
  /* Broken coal shines from flat, clean faces. */
  slope *= mix(1.0, 1.35, coal);
  vec3 T = normalize(vT), N = normalize(vN), S = cross(N, T);
  vec3 n = normalize(N - (T * slope.x + S * slope.y) * 0.95);
  vec3 eye = normalize(uFrom - vAt);

  vec3 shine;
  vec3 light = lit(vAt, n, eye, mix(18.0, 42.0, max(wet, coal)), 1.0, shine);
  /* Corners and the strip behind an arch keep their dark. */
  float bay = abs(fract(s / BAY + 0.5) - 0.5) * BAY;
  float shade = ground ? smoothstep(2.35, 1.5, abs(vAt.x)) * 0.7 + 0.3 : (0.35 + 0.65 * smoothstep(0.0, 0.7, vAt.y)) * (0.45 + 0.55 * smoothstep(0.02, 0.30, bay));
  color = color * (light * shade * 5.2 + vec3(0.010, 0.0085, 0.0075));
  color += shine * shade * mix(0.10 + 0.95 * wet * near.z, 2.1, sat(coal)) * (ground ? 0.55 : 1.0);
  gl_FragColor = vec4(air(color, vAt), 1.0);
}
`;

export const PARTS_VERTEX = /* glsl */ `
${PLACE}
attribute vec4 aPart;
uniform float uFirst;
varying vec3 vAt;
varying vec3 vN;
varying vec4 vPart;
varying float vSeed;
void main() {
  float m = uFirst + float(gl_InstanceID);
  float id = aPart.y, s = m * BAY + position.z;
  vec2 dice = h22(vec2(m * 1.7 + 3.0, id * 5.3 + 1.0));
  vec3 p = vec3(position.xy, -s);
  vec3 n = vec3(normal.xy, -normal.z);
  bool here = true;
  if (id < ${f(PART.board)} || (id >= ${f(PART.joint)} && id < ${f(PART.sleeper)})) {
    here = stands(m) > 0.5;
    /* An arch is set by hand and pressed by the mountain. */
    p.xy += (h22(vec2(m, 3.0)) - 0.5) * 0.05;
  } else if (id < ${f(PART.joint)}) {
    /* Boards: a closed roof at first, then gaps, then bare rock. */
    float side = abs(id - ${f(PART.board + 8)}) / 8.0;
    float share = mix(mix(0.97, 0.62, smoothstep(5.0, 13.0, s)), 0.0, smoothstep(17.0, 21.0, s));
    here = dice.x < share - 0.35 * side * smoothstep(3.0, 9.0, s) && s < 22.0;
    p.xy += normal.xy * 0.0 + (dice - 0.5) * 0.045;
    p.y += (dice.x - 0.5) * 0.05 * (position.z / BAY - 0.5);
  } else if (id < ${f(PART.rail)}) {
    p.z += (dice.x - 0.5) * 0.10;
    p.x += (dice.y - 0.5) * 0.12;
    p.y += (dice.x - 0.5) * 0.02 + 0.03 * (dice.y - 0.5) * position.x;
  } else if (id >= ${f(PART.cable)} && id < ${f(PART.pipe)}) {
    here = m < ${f(LAST_CABLE)};
    p.y -= (dice.x - 0.5) * 0.10 * (position.z / BAY) * (1.0 - position.z / BAY) * 4.0;
  } else if (id == ${f(PART.flange)}) here = mod(m, 3.0) < 0.5;
  vAt = p;
  vN = n;
  vPart = aPart;
  vSeed = dice.y;
  vec3 world = bent(p);
  gl_Position = here ? seen(world) : vec4(2.0, 2.0, 2.0, 1.0);
}
`;

export const PARTS_FRAGMENT = /* glsl */ `
${PLACE}
${LIGHT}
uniform sampler2D uRock;
varying vec3 vAt;
varying vec3 vN;
varying vec4 vPart;
varying float vSeed;
void main() {
  if (uMirror > 0.5 && bent(vAt).y < WATER_Y - 0.02) discard;
  vec3 n = normalize(vN), eye = normalize(uFrom - vAt);
  if (dot(n, eye) < 0.0 && vPart.x > 2.5) n = -n;
  float kind = vPart.x;
  vec2 q = vPart.zw;
  vec3 color;
  float gloss = 30.0, shiny = 0.5, shade = 1.0, shadows = 0.0;
  float s = -vAt.z;
  if (kind < 0.5) {
    /* Rolled steel, rusty where water ran over it. */
    vec4 rust = texture2D(uRock, vec2(q.x * 0.55, q.y * 0.8 + vSeed * 7.0));
    float amount = smoothstep(0.32, 0.62, rust.w + 0.25 * smoothstep(20.0, 40.0, s) - 0.08);
    color = mix(vec3(0.115, 0.105, 0.098), vec3(0.150, 0.066, 0.028), amount) * (0.6 + 0.6 * rust.z);
    n = normalize(n + vec3(rust.x - 0.5, rust.y - 0.5, 0.0) * 0.30);
    gloss = mix(38.0, 12.0, amount);
    shiny = mix(1.15, 0.22, amount);
  } else if (kind < 1.5) {
    /* Sawn boards, grey from dust. */
    vec4 grain = texture2D(uRock, vec2(q.x * 0.13 + vSeed * 9.0, q.y * 1.9 + vSeed * 3.0));
    float line = noise(vec2(q.x * 1.3 + vSeed * 40.0, q.y * 95.0));
    color = mix(vec3(0.215, 0.135, 0.075), vec3(0.120, 0.090, 0.062), vSeed) * (0.45 + 0.75 * line) * (0.55 + 0.7 * grain.w);
    n = normalize(n + vec3(grain.x - 0.5, grain.y - 0.5, 0.0) * 0.25);
    gloss = 14.0;
    shiny = 0.10;
    shadows = 1.0;
  } else if (kind < 2.5) {
    /* The head of a rail is polished by wheels. */
    float head = vPart.y > ${f(PART.rail + 0.5)} && vPart.y < ${f(PART.rail + 1.5)} ? 1.0 : 0.0;
    if (vPart.y > ${f(PART.plug - 0.5)}) head = 0.7;
    color = mix(vec3(0.085, 0.052, 0.034), vec3(0.200, 0.190, 0.180), head);
    gloss = mix(16.0, 34.0, head);
    shiny = mix(0.3, 2.4, head);
  } else if (kind < 3.5) {
    color = vec3(0.026, 0.024, 0.023);
    gloss = 24.0;
    shiny = 0.42;
  } else {
    vec4 worn = texture2D(uRock, vec2(q.x * 0.4 + vSeed, q.y * 1.2));
    float bare = smoothstep(0.60, 0.70, worn.w);
    color = mix(vec3(0.200, 0.150, 0.072), vec3(0.110, 0.058, 0.030), bare) * (0.65 + 0.5 * worn.z);
    gloss = 30.0;
    shiny = 0.55 * (1.0 - bare * 0.7);
  }
  vec3 shine;
  vec3 light = lit(vAt, n, eye, gloss, shadows, shine);
  shade *= 0.45 + 0.55 * smoothstep(-0.05, 0.6, vAt.y);
  color = color * (light * shade * 5.2 + vec3(0.010, 0.0085, 0.0075)) + shine * shiny * shade;
  gl_FragColor = vec4(air(color, vAt), 1.0);
}
`;

/** Bulkhead lamps: glass behind a wire guard. */
export const LAMP_VERTEX = /* glsl */ `
${PLACE}
varying vec3 vN;
varying vec3 vAt;
varying float vGlass;
varying vec3 vLight;
void main() {
  float k = float(gl_InstanceID);
  vec3 p = vec3(${f(LAMP_AT.x)}, ${f(LAMP_AT.y)}, -(k + 0.5) * GAP) + position;
  vN = normal;
  vAt = p;
  vGlass = uv.x;
  vLight = uLamps[gl_InstanceID];
  gl_Position = seen(bent(p));
}
`;
export const LAMP_FRAGMENT = /* glsl */ `
${PLACE}
varying vec3 vN;
varying vec3 vAt;
varying float vGlass;
varying vec3 vLight;
void main() {
  vec3 n = normalize(vN), eye = normalize(uFrom - vAt);
  float face = abs(dot(n, eye));
  vec3 color = mix(vec3(0.05, 0.045, 0.04) * (0.3 + vLight.r * 0.5), vLight * (1.3 + 3.2 * face * face) + vLight.r * 0.5 * face, vGlass);
  float d = distance(vAt, uFrom);
  gl_FragColor = vec4(color * exp(-d * uThick * 0.5), 1.0);
}
`;

/** Dusty air around a lamp. */
export const GLOW_VERTEX = /* glsl */ `
${PLACE}
varying vec2 vUv;
varying vec3 vLight;
uniform vec2 uLens;
void main() {
  float k = float(gl_InstanceID);
  vec3 p = vec3(${f(LAMP_AT.x)}, ${f(LAMP_AT.y - 0.06)}, -(k + 0.5) * GAP);
  float d = distance(p, uFrom);
  vUv = position.xy;
  /* Those that are passed do not flash into the face. */
  vLight = uLamps[gl_InstanceID] * smoothstep(0.4, 2.2, uFrom.z - p.z) * exp(-d * uThick * 0.8);
  vec4 at = seen(bent(p));
  gl_Position = at.w > 0.2 && vLight.r > 0.002 ? at + vec4(position.xy * uLens * (1.5 + d * 0.05), 0.0, 0.0) : vec4(2.0, 2.0, 2.0, 1.0);
}
`;
export const GLOW_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vLight;
void main() {
  float d = length(vUv);
  float halo = exp(-d * 5.5) * 0.55 + exp(-d * d * 60.0) * 0.9 + exp(-d * d * 5.0) * 0.045;
  gl_FragColor = vec4(vLight * halo * smoothstep(1.0, 0.75, d), 1.0);
}
`;

/** Dust. It can only be seen where light falls through it. */
export const DUST_VERTEX = /* glsl */ `
${PLACE}
varying vec3 vLight;
uniform float uPixels;       /* height of the picture */
void main() {
  float ahead = 11.0;
  float drift = uTime * (0.03 + 0.05 * fract(position.x * 7.0));
  float s = -uFrom.z + 0.5 + mod(position.z * ahead + uFrom.z - drift, ahead);
  float x = (position.x - 0.5) * 3.7 + 0.10 * sin(uTime * 0.31 + position.y * 40.0);
  float y = 0.15 + position.y * 2.9 + 0.12 * sin(uTime * 0.23 + position.x * 50.0);
  vec3 p = vec3(x, y, -s);
  vec3 light = vec3(0.0);
  float near = floor(s / GAP);
  for (int i = -1; i <= 1; i++) {
    float k = near + float(i);
    if (k < 0.0 || k > ${f(LAMPS - 1)}) continue;
    vec3 to = vec3(${f(LAMP_AT.x)}, ${f(LAMP_AT.y)}, -(k + 0.5) * GAP) - p;
    light += uLamps[int(k)] * 0.55 / (0.12 + dot(to, to));
  }
  vec3 from = p - uFrom;
  float d = length(from);
  light += vec3(1.0, 0.80, 0.52) * uHelmet * smoothstep(0.93, 0.995, dot(from / d, uAim)) * 0.55 / (0.6 + d * 0.4);
  float edge = smoothstep(0.5, 1.2, d) * smoothstep(ahead, ahead - 3.0, d);
  vLight = min(light, vec3(1.6)) * edge * (0.35 + 0.65 * fract(position.y * 13.0));
  gl_Position = seen(bent(p));
  gl_PointSize = clamp(uPixels * 0.0072 / d, 1.0, 7.0);
}
`;
export const DUST_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vLight;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vLight * smoothstep(1.0, 0.1, d) * 0.55, 1.0);
}
`;

/** The water in the lowest part. It shows the drift once more, upside down and not quite still. */
export const WATER_VERTEX = /* glsl */ `
${PLACE}
varying vec3 vAt;
void main() {
  float s = position.y;
  vAt = vec3(position.x, WATER_Y + fallAt(s), -s);
  gl_Position = uEye * vec4(bent(vec3(position.x, 0.0, -s)).x, WATER_Y, -s, 1.0);
}
`;
export const WATER_FRAGMENT = /* glsl */ `
${PLACE}
${LIGHT}
uniform sampler2D uReflection;
uniform vec2 uPicture;
varying vec3 vAt;
/* Something drips from the roof now and then. */
float ring(vec2 p, float n) {
  float t = uTime * 0.31 + n * 0.37, turn = floor(t);
  t = fract(t);
  vec2 at = (h22(vec2(turn, n * 9.0 + 2.0)) - 0.5) * vec2(2.8, 7.0) + vec2(0.0, -46.5);
  float r = length(p - at), front = t * 2.6;
  return sin((r - front) * 26.0) * exp(-abs(r - front) * 5.0) * exp(-t * 3.4) * step(0.0001, uTime);
}
float swell(vec2 p) {
  return noise(p * vec2(2.1, 1.3) + vec2(uTime * 0.10, uTime * 0.07)) * 0.55 + noise(p * vec2(5.3, 3.4) - vec2(uTime * 0.13, uTime * 0.19)) * 0.28
    + 0.11 * (ring(p, 0.0) + ring(p, 1.0) + ring(p, 2.0));
}
void main() {
  vec2 p = vAt.xz;
  float e = 0.03;
  float h = swell(p);
  vec2 slope = vec2(swell(p + vec2(e, 0.0)) - h, swell(p + vec2(0.0, e)) - h) / e;
  vec3 n = normalize(vec3(-slope.x * 0.10, 1.0, -slope.y * 0.10));
  vec3 eye = normalize(uFrom - vAt);
  float d = distance(uFrom, vAt);
  vec2 uv = gl_FragCoord.xy / uPicture + vec2(slope.x, slope.y * 1.6) * 0.020 / (0.7 + d * 0.16);
  vec3 mirror = texture2D(uReflection, clamp(uv, 0.002, 0.998)).rgb;
  float fresnel = 0.05 + 0.95 * pow(1.0 - sat(dot(eye, n)), 3.0);
  vec3 shine;
  vec3 light = lit(vAt, n, eye, 420.0, 0.0, shine);
  float shore = sat((WATER_Y + fallAt(-vAt.z)) * 7.0);
  vec3 color = vec3(0.010, 0.009, 0.008) + light * vec3(0.016, 0.013, 0.010);
  color += mirror * fresnel * 1.25 + shine * 2.2;
  gl_FragColor = vec4(air(color, vAt), smoothstep(0.0, 0.6, shore));
}
`;
