import { PEEL_GLSL } from './peel';
import { SDF_HELPERS, VOLUME_EXTENT } from './sdf';
import { STUDIO_FUNCTION, STUDIO_UNIFORMS } from './studio';

/**
 * The liquid metal. A bounding box is rasterised and the implicit surface inside it is marched.
 *
 * Two baked volumes are sampled. `uMix` moves between them: matter first gathers into a droplet, then
 * runs out into the new silhouette, with the change sweeping across the form along `uMorphDir`.
 */
export const METAL_VERTEX = /* glsl */ `
out vec3 vLocal;
uniform float uReach;       /* half size of the marched box. Bent metal needs a little more room. */
void main() {
  vLocal = position * uReach;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vLocal, 1.0);
}
`;

export const FIELD_GLSL = /* glsl */ `
uniform sampler3D uVolA;
uniform sampler3D uVolB;
uniform float uMix;
uniform vec3 uMorphDir;
uniform float uBridge;      /* droplet radius at the middle of a morph */
uniform float uTime;
uniform float uWobble;      /* amplitude of the resting surface motion */
uniform float uSwirl;       /* extra twist, driven by speed */
uniform float uBent;        /* 0 while nothing below is in use */
uniform vec4 uPointer;      /* local position, w = pull, negative when pressed in */
uniform vec3 uFlick;        /* skin dragged along by a passing pointer */
uniform vec3 uLag;          /* the outside trails behind the movement of the whole */
uniform float uTwist;       /* and behind its rotation */
uniform vec4 uCut;          /* direction between two parts, w = width of the gap */
uniform vec3 uNeck;         /* place of the cut, thinning of the necks, turn of the parts */
uniform vec4 uRipple;       /* local position, w = age in seconds, negative when idle */
uniform float uPulse;       /* uniform swell, used for heartbeat and press */

const float EXT = ${VOLUME_EXTENT.toFixed(4)};

float volLinear(sampler3D s, vec3 p) { return textureLod(s, p / (2.0 * EXT) + 0.5, 0.0).r; }

/*
 * What the visitor does to the metal. Space is bent before the form is looked up, so one lookup is still enough.
 * Returns the bent place, and in w how much closer the surface may be than the volume says.
 */
vec4 bend(vec3 p, out float neck) {
  /* Nearby metal reaches for the pointer, gives way to a press, and is dragged along by a quick stroke. */
  vec3 to = p - uPointer.xyz;
  float near = exp(-dot(to, to) * 3.6);
  float pull = uPointer.w * 0.8;
  p += to * pull * near - uFlick * near;
  float slack = 1.0 + (abs(pull) + 1.6 * length(uFlick)) * near + 1.5 * length(uLag);

  /* Two parts and the liquid between them: what fills the gap is the cut face itself, drawn out and thinned. */
  neck = 0.0;
  if (uCut.w > 0.002) {
    float h = dot(p, uCut.xyz) - uNeck.x;
    float e = min(abs(h), uCut.w * 0.5) / (uCut.w * 0.5);
    neck = uNeck.y * (1.0 - e * e * (3.0 - 2.0 * e));
    p -= uCut.xyz * sign(h) * e * uCut.w * 0.5;
    float a = uNeck.z * sign(h) * e, c = cos(a), s = sin(a);
    p = p * c + cross(uCut.xyz, p) * s + uCut.xyz * dot(uCut.xyz, p) * (1.0 - c);
    slack += 0.5;
  }

  p += uLag * dot(p, p);
  p.xz = rot2(uTwist * dot(p, p)) * p.xz;
  return vec4(p, slack);
}

/* Three sines at once, near enough, for a fraction of the price. This runs for every step of every ray. */
vec3 waves(vec3 a) {
  vec3 x = fract(a * 0.15915494) * 2.0 - 1.0;
  vec3 y = 4.0 * x * (abs(x) - 1.0);
  return y * (0.775 + 0.225 * abs(y));
}

/* Smooth motion of the skin at rest and the twist it takes on while moving. */
vec3 warp(vec3 p) {
  if (uSwirl != 0.0) p.xz = rot2(uSwirl * p.y) * p.xz;
  return p + uWobble * waves(p.yzx * vec3(2.7, 2.9, 2.5) + p.zxy * vec3(1.3, -1.1, 1.7) + uTime * vec3(0.83, 0.71, -0.67));
}

float blendField(vec3 p, float a, float b) {
  float phase = 0.5 + 0.5 * dot(p, uMorphDir);
  float t = sat(uMix * 1.45 - 0.45 * phase);
  float s = t * t * (3.0 - 2.0 * t);
  float w = 4.0 * s * (1.0 - s);
  float d = mix(a, b, s);
  float drop = length(p) - uBridge * (0.35 + 0.65 * w);
  return mix(d, smin(d, drop, 0.34), sat(w * 1.6));
}

float finishField(vec3 p, float d) {
  if (uPointer.w > 0.001) {
    /* A drop of it always reaches the pointer. */
    float bead = length(p - uPointer.xyz) - 0.085 * uPointer.w;
    d = smin(d, bead + (1.0 - min(uPointer.w, 1.0)) * 0.4, 0.40 * uPointer.w + 0.001);
  }
  if (uRipple.w >= 0.0) {
    float r = length(p - uRipple.xyz);
    float front = uRipple.w * 1.9;
    d += 0.030 * sin((r - front) * 17.0) * exp(-6.0 * abs(r - front)) * exp(-2.1 * uRipple.w);
  }
  return d - uPulse;
}

float fieldFast(vec3 p) {
  float neck = 0.0;
  vec4 at = vec4(p, 1.0);
  if (uBent > 0.0) at = bend(p, neck);
  vec3 q = warp(at.xyz);
  float d = volLinear(uVolA, q);
  if (uMix > 0.0) d = blendField(q, d, volLinear(uVolB, q));
  return finishField(p, (d + neck) / at.w);
}
`;

/**
 * Smooth sampling and normals.
 *
 * Direct3D's shader compiler, which every browser on Windows goes through, copies each function into each
 * place it is called and unrolls loops whose length it can see. Written the obvious way this shader took
 * fifteen seconds to compile. Loops that start at ZERO, a zero the compiler cannot prove, stay loops, and
 * the same picture now compiles in under one. Keep it that way: measure before adding another call.
 */
const DETAIL_GLSL = /* glsl */ `
#define ZERO int(min(uTime, 0.0))

/* Tricubic B-spline lookup in eight trilinear taps. C2 continuous, so reflections have no facets. */
float volCubic(sampler3D s, vec3 p) {
  vec3 n = vec3(textureSize(s, 0));
  vec3 c = (p / (2.0 * EXT) + 0.5) * n - 0.5;
  vec3 i = floor(c), f = c - i;
  vec3 f2 = f * f, f3 = f2 * f, o = 1.0 - f;
  vec3 w0 = o * o * o / 6.0;
  vec3 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec3 w3 = f3 / 6.0;
  vec3 g1 = 1.0 - w0 - w1;
  vec3 g0 = 1.0 - g1;
  vec3 h0 = (i - 0.5 + w1 / g0) / n;
  vec3 h1 = (i + 1.5 + w3 / g1) / n;
  float sum = 0.0;
  for (int k = ZERO; k < 8; k++) {
    vec3 side = vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1));
    vec3 w = mix(g0, g1, side);
    sum += textureLod(s, mix(h0, h1, side), 0.0).r * w.x * w.y * w.z;
  }
  return sum;
}

float fieldFine(vec3 p) {
  float neck = 0.0;
  vec4 at = vec4(p, 1.0);
  if (uBent > 0.0) at = bend(p, neck);
  vec3 q = warp(at.xyz);
  float d;
  if (uMix <= 0.0) d = volCubic(uVolA, q);
  else d = blendField(q, volLinear(uVolA, q), volLinear(uVolB, q));
  return finishField(p, (d + neck) / at.w);
}

vec3 corner(int i) { return vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) * 2.0 - 1.0; }

vec3 fieldNormal(vec3 p, float e) {
  vec3 n = vec3(0.0);
  for (int i = ZERO; i < 4; i++) { vec3 k = corner(i); n += k * fieldFine(p + k * e); }
  return normalize(n);
}

vec3 fieldNormalFast(vec3 p, float e) {
  vec3 n = vec3(0.0);
  for (int i = ZERO; i < 4; i++) { vec3 k = corner(i); n += k * fieldFast(p + k * e); }
  return normalize(n);
}
`;

/** Pixels along one side of a tile that shares one scout ray. */
export const SCOUT_TILE = 8;

const BOX_GLSL = /* glsl */ `
vec2 boxHit(vec3 ro, vec3 rd, vec3 h) {
  vec3 m = 1.0 / rd;
  vec3 n = m * ro;
  vec3 k = abs(m) * h;
  vec3 t1 = -n - k, t2 = -n + k;
  return vec2(max(max(t1.x, t1.y), t1.z), min(min(t2.x, t2.y), t2.z));
}
`;

/**
 * Half of the work of a ray is crossing empty space, and neighbouring rays cross the same space. So one scout per tile
 * goes first, carrying a cone as wide as its tile, and stops before anything can touch that cone. The rays of the tile
 * then start where the scout stopped, and tiles without metal are done at once.
 */
export const SCOUT_VERTEX = /* glsl */ `
out vec3 vLocal;
uniform float uReach;
uniform vec2 uFit;          /* the last row and column of tiles may stick out of the window */
void main() {
  vLocal = position * uReach;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vLocal, 1.0);
  gl_Position.xy = (gl_Position.xy + gl_Position.w) * uFit - gl_Position.w;
}
`;

export const SCOUT_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler3D;
in vec3 vLocal;
layout(location = 0) out highp vec4 pc_fragColor;
uniform vec3 uCamLocal;
uniform float uPixel;
uniform float uReach;
${SDF_HELPERS}
${FIELD_GLSL}
${BOX_GLSL}
void main() {
  vec3 rd = normalize(vLocal - uCamLocal);
  vec2 span = boxHit(uCamLocal, rd, vec3(uReach * 0.985));
  /* Half the diagonal of a tile, and room for the soft edge of the silhouette. */
  float cone = uPixel * ${(SCOUT_TILE * 0.75 + 1.8).toFixed(2)};
  float t = max(span.x, 0.0) + 0.002;
  for (int i = int(min(uTime, 0.0)); i < 48; i++) {
    float room = fieldFast(uCamLocal + rd * t) - cone * t;
    if (room < 0.0) break;
    t += max(room * 0.9, 0.003);
    if (t > span.y) { t = 1e4; break; }
  }
  pc_fragColor = vec4(t, 0.0, 0.0, 1.0);
}
`;

export const METAL_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler3D;

in vec3 vLocal;
layout(location = 0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor

uniform vec3 uCamLocal;
uniform mat4 uModel;
uniform mat3 uNormalToWorld;
uniform mat4 uViewProjection;
uniform float uPixel;       /* pixel cone: world size of a pixel per unit distance, in local units */
uniform float uOpacity;
uniform float uPeel;        /* 0 whole, 1 fully dissolved */
uniform vec3 uTint;         /* metal colour */
uniform float uRough;
uniform int uSteps;
uniform int uBounceSteps;
uniform int uSpread;         /* 1 where there is time to split the light a little, otherwise 0 */
uniform sampler2D uScout;   /* distance at which the rays of a tile may start */
uniform float uGlow;        /* emissive edge while peeling */
uniform float uReach;

${SDF_HELPERS}
${STUDIO_UNIFORMS}
${STUDIO_FUNCTION}
${FIELD_GLSL}
${DETAIL_GLSL}

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

${PEEL_GLSL}
${BOX_GLSL}
vec3 envAt(vec3 localDir, float rough) { return studio(normalize(uNormalToWorld * localDir), rough); }

/* Light leaving the surface at p towards the camera, before tone mapping. */
vec3 shadeMetal(vec3 p, vec3 rd, float glow) {
  /* While two volumes blend they are read linearly, so the normal is taken over a wider step. */
  vec3 n = fieldNormal(p, uMix > 0.0 ? 0.034 : 0.011);
  vec3 v = -rd;
  float nv = dot(n, v);
  if (nv < 0.02) { n = normalize(n + v * (0.02 - nv)); nv = 0.02; }

  float smudge = weave(p * 1.7 + 7.0);
  float rough = uRough * mix(0.75, 1.5, smudge);

  /* How far the mirror direction swings across this pixel. Panels are blurred by exactly that much, */
  /* so a highlight thinner than a pixel fades instead of breaking into dots. */
  vec3 r = reflect(rd, n);
  float footprint = min(length(fwidth(r)), 1.1);
  float filtered = rough + footprint * 0.46 + pow(1.0 - nv, 4.0) * 0.06;

  /* One real bounce: the metal sees itself. */
  float bt = 0.030;
  bool bounced = false;
  for (int i = ZERO; i < uBounceSteps; i++) {
    float bd = fieldFast(p + n * 0.012 + r * bt);
    if (bd < 0.006) { bounced = true; break; }
    bt += max(bd * 0.95, 0.02);
    if (bt > 2.2) break;
  }
  vec3 seen = r;
  vec3 through = vec3(1.0);
  if (bounced) {
    vec3 m = fieldNormalFast(p + n * 0.012 + r * bt, 0.03);
    seen = reflect(r, m);
    through = mix(uTint * 0.86, vec3(1.0), pow(1.0 - sat(dot(m, -r)), 5.0)) * 0.88;
    filtered = filtered * 2.0 + 0.05;
  }
  /* Slight dispersion in the reflection. Barely visible, but it stops highlights looking digital. */
  vec3 refl = vec3(0.0);
  for (int i = ZERO; i < 3; i++) {
    vec3 c = envAt(seen + n * (0.012 * float((1 - i) * uSpread)), filtered);
    if (bounced || uSpread == 0) { refl = c; break; }
    refl += c * vec3(float(i == 0), float(i == 1), float(i == 2));
  }
  refl *= through;

  /* Contact shading from the field itself. */
  float ao = 1.0;
  float reach = 0.06, weight = 3.2;
  for (int i = ZERO; i < 3; i++) {
    ao -= (reach - fieldFast(p + n * reach)) * weight;
    reach *= 2.4;
    weight *= 0.45;
  }
  ao = sat(ao);

  float fres = pow(1.0 - nv, 5.0) * (1.0 - 0.6 * sat(footprint));
  vec3 col = refl * mix(uTint, vec3(1.0), fres) * mix(0.42, 1.0, ao);

  /* A trace of wide diffuse sheen keeps large dark areas legible as form. */
  vec3 nw = normalize(uNormalToWorld * n);
  col += (0.010 + 0.016 * sat(nw.y * 0.5 + 0.5)) * ao * uTint;
  return col + uKey * glow * uGlow;
}

/* Peeling skin: matter dissolves along a woven front and leaves a hot edge. Negative means gone. */
float peelEdge(vec3 p) { return (peelAt(p) - uPeel) * 1.08; }

void main() {
  vec3 ro = uCamLocal;
  vec3 rd = normalize(vLocal - uCamLocal);
  vec2 span = boxHit(ro, rd, vec3(uReach * 0.985));
  if (span.x > span.y || span.y < 0.0) discard;

  float t = texelFetch(uScout, ivec2(gl_FragCoord.xy) / ${SCOUT_TILE}, 0).r;
  if (t > 9e3) discard;
  t = max(t, max(span.x, 0.0) + 0.002);
  float d = 0.0, closest = 1e3, closestT = t;
  bool hit = false;
  float relax = uMix > 0.0 ? 0.74 : 0.92;
  for (int i = ZERO; i < uSteps; i++) {
    d = fieldFast(ro + rd * t);
    float cone = d / (uPixel * t);
    if (cone < closest) { closest = cone; closestT = t; }
    if (d < 0.0012) { hit = true; break; }
    t += max(d * relax, 0.004);
    if (t > span.y) break;
  }

  /* A ray that only grazed the silhouette still contributes, which gives a soft one pixel edge. */
  float alpha = hit ? 1.0 : 1.0 - smoothstep(0.0, 1.15, closest);
  if (alpha < 0.004) discard;
  if (!hit) t = closestT;

  vec3 p = ro + rd * t;
  float glow = 0.0;
  if (uPeel > 0.0) {
    float edge = peelEdge(p);
    if (edge < 0.0) discard;
    glow = exp(-edge * 34.0) * smoothstep(0.0, 0.12, uPeel);
  }

  gl_FragColor = vec4(shadeMetal(p, rd, glow), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>

  /* Break up banding on near-black gradients. */
  gl_FragColor.rgb += (hash13(vec3(gl_FragCoord.xy, fract(uTime) * 61.0)) - 0.5) / 255.0;
  float a = alpha * uOpacity;
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);

  vec4 clip = uViewProjection * uModel * vec4(p, 1.0);
  gl_FragDepth = clamp((clip.z / clip.w) * 0.5 + 0.5, 0.0, 1.0);
}
`;
