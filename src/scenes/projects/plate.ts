import { ShaderMaterial, Vector2, Vector3, Vector4, type Texture } from 'three';
import { STUDIO_FUNCTION, STUDIO_UNIFORMS } from '@/stage/metal/glsl/studio';
import { linear, studioUniforms } from '@/stage/metal/studioUniforms';

/** Half the width of a plate, in its own space. Same proportions as the faces of the cube the metal forms. */
export const HALF = 0.56;
export const THICKNESS = 0.15;

const VERTEX = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTangentW;
varying vec3 vLocal;
varying vec3 vLocalNormal;
varying vec3 vSight;
void main() {
  vLocal = position;
  vLocalNormal = normal;
  /* From the eye to this point, in the space of the plate. */
  vSight = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vTangentW = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTangentW;
varying vec3 vLocal;
varying vec3 vLocalNormal;
varying vec3 vSight;
uniform vec3 uTint;
uniform vec3 uGlow;         /* the project's own light */
uniform sampler2D uMask;    /* signed distance of the mark, 0.5 is its outline */
uniform vec2 uMaskScale;
uniform float uMark;        /* 1 when the mark is cut in */
uniform float uNiche;       /* 1 when the face has opened into a lit niche for the form */
uniform float uLit;         /* how much of its own light the plate gives */
uniform float uDim;
uniform vec4 uTorch;        /* light in the visitor's hand: place in the world, and strength */
uniform vec4 uBeacon;       /* the chosen plate, as its neighbours see it */
uniform vec3 uBeaconTint;
float sat(float x) { return clamp(x, 0.0, 1.0); }
${STUDIO_UNIFORMS}
${STUDIO_FUNCTION}

const float MARK_DEPTH = 0.056;
const float NICHE_DEPTH = 0.112;
const int STEPS = 11;

float hash11(float x) { float q = fract(x * 0.1031); q *= q + 33.33; q *= q + q; return fract(q); }
float hash21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float nicheEdge(vec2 q) {
  float h = 0.455 * uNiche;
  vec2 d = abs(q) - h + 0.075;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.075;
}
/* How deep the metal is cut away here. */
float cut(vec2 q) {
  float d = textureLod(uMask, clamp(q * uMaskScale + 0.5, 0.0, 1.0), 0.0).r;
  float mark = smoothstep(0.485, 0.66, d) * uMark * MARK_DEPTH;
  float niche = smoothstep(0.0, 0.030, -nicheEdge(q)) * smoothstep(0.02, 0.3, uNiche) * NICHE_DEPTH;
  return max(mark, niche);
}
/* Shine of a small light. Metal that was brushed along t spreads it into a long streak across the grain. */
float shine(vec3 toLight, vec3 v, vec3 n, vec3 t, vec3 b, vec2 width, float slip) {
  vec3 h = normalize(toLight + v);
  float hn = max(dot(h, n), 0.05);
  vec2 k = vec2(dot(h, t) + slip, dot(h, b)) / (width * hn);
  return exp(-dot(k, k)) * sat(dot(n, toLight) * 1.6);
}

void main() {
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 n = normalize(vNormalW);
  vec3 t = normalize(vTangentW);
  vec3 b = normalize(cross(n, t));

  /* 1 on the broad faces, 0 on bevels and sides. */
  float face = smoothstep(0.90, 0.985, abs(vLocalNormal.z));
  float front = step(0.5, vLocalNormal.z) * face;

  /* Look into what is cut out of the face: follow the line of sight down until it meets metal. */
  vec2 q = vLocal.xy;
  float depth = 0.0;
  vec2 slope = vec2(0.0);
  if (front > 0.5 && cut(q) > 0.0004) {
    vec2 run = vSight.xy / max(-vSight.z, 0.2);
    float stride = NICHE_DEPTH * 1.04 / float(STEPS);
    float before = cut(q);
    float after = 0.0;
    for (int i = int(min(uDim, 0.0)); i < STEPS; i++) {
      depth += stride;
      after = cut(q + run * depth) - depth;
      if (after <= 0.0) break;
      before = after;
    }
    depth -= stride * sat(-after / max(before - after, 1e-4));
    q += run * depth;
    vec2 e = vec2(0.0045, 0.0);
    slope = vec2(cut(q + e.xy) - cut(q - e.xy), cut(q + e.yx) - cut(q - e.yx)) / (2.0 * e.x);
  }
  float wall = sat(length(slope) * 0.75);
  float inMark = smoothstep(0.25, 0.8, depth / MARK_DEPTH) * uMark;
  float inNiche = smoothstep(0.45, 0.9, depth / NICHE_DEPTH) * step(0.02, uNiche);
  float inside = max(inMark, inNiche);

  /* Faces are a little domed, so they pick up a gradient instead of one flat tone. */
  float dome = 0.34 * face * (1.0 - 0.6 * inside);
  n = normalize(n + dome * (t * q.x + b * q.y * sign(vLocalNormal.z)) + t * slope.x + b * slope.y);

  vec3 r = reflect(-v, n);
  float nv = sat(dot(n, v));
  float footprint = min(length(fwidth(r)), 1.2);
  float rough = 0.05 + footprint * 0.11 + pow(1.0 - nv, 4.0) * 0.08;

  /* Fine horizontal grain. One loop for both finishes, so that the studio is compiled once. */
  float brushed = 0.30 * face * (1.0 - inside) * (1.0 - wall);
  bool grained = brushed > 0.001;
  float line = hash11(floor(vLocal.y * 420.0) + 3.0) - 0.5;
  float blur = rough + (grained ? 0.10 : inside * (1.0 - wall) * 0.20);
  int taps = grained ? 7 : 1;
  vec3 light = vec3(0.0);
  float total = 0.0;
  for (int i = int(min(uDim, 0.0)); i < taps; i++) {
    float k = grained ? float(i - 3) / 3.0 : 0.0;
    float weight = 1.0 - 0.72 * k * k;
    light += studio(reflect(-v, normalize(n + t * k * brushed + b * line * (grained ? 0.03 : 0.0))), blur) * weight;
    total += weight;
  }
  light /= total;

  float fres = pow(1.0 - nv, 5.0);
  vec3 col = light * mix(uTint, vec3(1.0), fres);
  col += (0.010 + 0.016 * sat(n.y * 0.5 + 0.5)) * uTint;

  /* Walls of a cut catch the light of whatever glows at its bottom. */
  float buried = sat(depth / MARK_DEPTH);
  float shade = mix(1.0, 0.45 + 0.55 * sat(dot(n, normalize(vec3(-0.45, 0.62, 0.65)))), buried * 0.8);

  /* The bottom of the mark is enamel in the project's colour. It lights up from below. */
  vec2 mq = q * uMaskScale + 0.5;
  float room = textureLod(uMask, clamp(mq, 0.0, 1.0), 0.0).r;
  float core = smoothstep(0.55, 1.0, room);
  vec3 enamel = uGlow * (0.10 + 0.12 * core) * shade + light * uGlow * 1.25;
  enamel += uGlow * uLit * (0.55 + 1.05 * core) + uLit * uLit * core * vec3(0.12);
  col = mix(col, enamel, inMark * (1.0 - 0.55 * wall) * (1.0 - inNiche));

  /* The niche has a strip of light hidden all along its edge. */
  float rim = -nicheEdge(q);
  float strip = exp(-max(rim, 0.0) * 8.5);
  vec3 lining = light * 0.34 * uTint + uGlow * (0.030 + strip * 1.15) * uLit;
  lining += uGlow * uLit * wall * 0.9;
  /* The form floats in the middle and keeps some of that light to itself. */
  lining *= 1.0 - 0.55 * exp(-dot(q - vec2(0.03, -0.05), q - vec2(0.03, -0.05)) * 7.0);
  col = mix(col, lining, inNiche * uNiche);
  /* Light spills over the edges of both. */
  float spill = inside > 0.5 ? 0.0 : front * uLit;
  col += uGlow * spill * (uNiche * exp(-abs(rim) * 26.0) * 0.50 + (1.0 - uNiche) * smoothstep(0.26, 0.50, room) * 0.24);

  /* The visitor's own light. It glides over all plates as if they were one sheet of metal. */
  vec3 toTorch = uTorch.xyz - vWorld;
  float far2 = dot(toTorch, toTorch);
  toTorch /= sqrt(far2);
  vec2 lobe = mix(vec2(0.24), vec2(0.115, 0.62), front * (1.0 - inside) * (1.0 - wall));
  float slip = line * 0.10 * front;
  float torch = shine(toTorch, v, n, t, b, lobe, slip) * uTorch.w / (1.0 + far2 * 0.55);
  col += torch * mix(vec3(1.0), uKey, 0.30) * (1.0 - inside * 0.55) * (0.86 + 0.5 * line * front);

  /* What the chosen plate throws at the others, strongest on the edges that face it. */
  vec3 toBeacon = uBeacon.xyz - vWorld;
  float gap2 = dot(toBeacon, toBeacon);
  toBeacon /= sqrt(max(gap2, 1e-4));
  float caught = shine(toBeacon, v, n, t, b, vec2(0.42, 0.60), 0.0) * 0.8 + sat(dot(n, toBeacon)) * 0.16;
  col += uBeaconTint * caught * uBeacon.w / (1.0 + gap2 * 1.1);

  col *= uDim;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (hash21(gl_FragCoord.xy) - 0.5) / 255.0;
}
`;

/** Values that all six plates share: two lights that stand in the room. */
export interface PlateLights {
  uTorch: { value: Vector4 };
  uBeaconTint: { value: Vector3 };
}

export const createPlateLights = (): PlateLights => ({
  uTorch: { value: new Vector4(0, 0, 1, 0) },
  uBeaconTint: { value: new Vector3() },
});

export interface PlateUniforms extends Record<string, { value: unknown }> {
  uMask: { value: Texture | null };
  uMark: { value: number };
  uNiche: { value: number };
  uLit: { value: number };
  uDim: { value: number };
  uBeacon: { value: Vector4 };
}

/**
 * Brushed metal into which a mark is really cut: looking at it from the side shows the walls of the cut. When the
 * project is chosen the face opens further, into a niche with its own light, and the form of the project floats in it.
 */
export function createPlateMaterial(glow: string, lights: PlateLights): ShaderMaterial {
  return new ShaderMaterial({
    name: 'project-plate',
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      ...studioUniforms,
      ...lights,
      uTint: { value: linear('#E9EAEE') },
      uGlow: { value: linear(glow) },
      uMask: { value: null },
      uMaskScale: { value: new Vector2(0.78 / HALF / 1.12, 0.78 / HALF / 1.12) },
      uMark: { value: 0 },
      uNiche: { value: 0 },
      uLit: { value: 0 },
      uDim: { value: 1 },
      uBeacon: { value: new Vector4() },
    } satisfies PlateUniforms,
  });
}
