import { Vector2, Vector3, Vector4 } from 'three';

/**
 * The outpatient hall. One room for the whole page: floor, ceiling and walls are ruled like electrocardiogram paper,
 * lamps hang in even steps, and glass screens stand between the visitor and the far end.
 *
 * Every pixel follows one ray to the first surface, so the perspective, the ruling and the light always agree. Lamps
 * and the beating light are two separate lights: by night only the second one is left.
 */
export const HALL_GLSL = /* glsl */ `
uniform vec4 uEye;      /* vanishing point in the space of p, height of the eye in metres, focal length */
uniform vec2 uStand;    /* where the visitor stands, sideways and along the hall, in metres */
uniform vec2 uSize;     /* half the width and the height of the hall */
uniform float uFront;   /* lamps further away than this are lit, in metres */
uniform vec2 uDay;      /* the lamps count between these two heights of the window, in the space of p */
uniform vec4 uBeat;     /* place of the beating light, metres from the eye, and its strength */
uniform vec3 uBlood;    /* its colour */
uniform vec2 uShell;    /* how far the last beat has travelled, and how much of it is left */
uniform float uSpan;    /* size of the beating light. Small like a heart or wide like a wall of monitors */
uniform vec4 uCopy;     /* where text stands: middle and half size, in the space of p */
uniform float uCalm;    /* how much the ruling steps back there */
uniform float uCool;    /* how much the lamps are dimmed to a colder tone */

const float STEP = 2.7;        /* metres from lamp to lamp */
const float FINE = 0.06;       /* one small square */

/* Lines at every multiple of cell. They fade out before they could shimmer. */
float ruled(float x, float cell, float foot, float width) {
  float gap = abs(fract(x / cell + 0.5) - 0.5) * cell;
  return (1.0 - smoothstep(foot * width * 0.5, foot * (width * 0.5 + 1.0), gap)) * (1.0 - smoothstep(0.14, 0.4, foot / cell));
}
vec2 paper(vec2 at, vec2 foot) {
  float fine = max(ruled(at.x, FINE, foot.x, 0.4), ruled(at.y, FINE, foot.y, 0.4));
  float bold = max(ruled(at.x, FINE * 5.0, foot.x, 0.9), ruled(at.y, FINE * 5.0, foot.y, 0.9));
  return vec2(fine, bold);
}
float slab(float x, float size, float soft) { return 1.0 - smoothstep(size - soft, size + soft, abs(x)); }
/* Distance along the hall to the middle of the nearest lamp. */
float toLamp(float z) { return (fract(z / STEP) - 0.5) * STEP; }
float lit(float z) { return smoothstep(uFront, uFront + 1.6 + max(uFront, 0.0) * 0.25, z); }

vec3 backdrop(vec2 uv, vec2 p) {
  vec2 d = p - uEye.xy;
  float focal = uEye.w;
  float over = step(0.0, d.y);
  float rise = mix(uEye.z, uSize.y - uEye.z, over);
  float reach = uSize.x - sign(d.x) * uStand.x;
  float ty = rise / max(abs(d.y), 0.0002);
  float tx = reach / max(abs(d.x), 0.0002);
  float level = step(ty, tx);
  float t = min(min(tx, ty), 90.0);
  vec3 at = vec3(uStand.x + d.x * t, uEye.z + d.y * t, focal * t);
  float z = at.z + uStand.y;
  float fine = uPixel * t;
  float deep = uPixel * focal * t * t / mix(reach, rise, level);
  vec2 ruling = paper(vec2(mix(at.y, at.x, level), z), vec2(fine, deep));

  float corner = mix(min(at.y, uSize.y - at.y), uSize.x - abs(at.x), level);
  float shade = 1.0 - 0.42 * exp(-corner / 0.5) - 0.16 * exp(-corner / 0.09);
  float far = 1.0 - exp(-at.z / 15.0);
  float ground = level * (1.0 - over);
  float roof = level * over;

  /* Where people read, the ruling steps back. */
  vec2 q = abs(p - uCopy.xy) - uCopy.zw;
  float copy = uCalm * (1.0 - smoothstep(-0.05, 0.34, length(max(q, 0.0))));

  /* The lamps. */
  float below = 0.5 - 0.5 * cos(6.2831853 * z / STEP);
  float wash = mix(0.55 + 0.25 * below, 0.62 + 0.38 * at.y / uSize.y * below, 1.0 - level);
  wash = mix(wash, 0.30 + 0.12 * below, roof);
  vec3 day = mix(vec3(0.735, 0.800, 0.885), vec3(0.955, 0.975, 1.0), wash * shade);
  day = mix(day, day * vec3(0.90, 0.945, 1.0), uCool);
  day = mix(day, vec3(0.93, 0.955, 0.985), far * 0.75);
  vec3 blue = vec3(0.42, 0.55, 0.76);
  float ink = (0.15 * ruling.x + 0.34 * ruling.y) * (1.0 - 0.72 * copy) * (1.0 - far * 0.55);
  day = mix(day, blue, ink);
  day = mix(day, vec3(0.945, 0.965, 0.99), copy * 0.62);
  float lampZ = z - toLamp(z);
  float on = lit(lampZ - uStand.y);
  float panel = slab(at.x, uSize.x * 0.42, fine * 1.2 + 0.004) * slab(toLamp(z), 0.52, deep * 1.2 + 0.004) * roof;
  float frame = slab(at.x, uSize.x * 0.42 + 0.05, fine * 1.2 + 0.004) * slab(toLamp(z), 0.57, deep * 1.2 + 0.004) * roof - panel;
  day = mix(day, vec3(0.70, 0.76, 0.84), frame * 0.8);
  day = mix(day, vec3(1.0), panel);
  /* A polished floor shows the lamps again, softer because the ceiling is further away. */
  float t2 = t + uSize.y / max(abs(d.y), 0.0002);
  vec2 mirror = vec2(uStand.x + d.x * t2, focal * t2 + uStand.y);
  float soft = 0.16 + 0.018 * t2;
  float grazing = 1.0 - abs(d.y) / length(vec3(d, focal));
  float gleam = slab(mirror.x, uSize.x * 0.42, soft) * slab(toLamp(mirror.y), 0.5, soft + 0.2) * ground * (0.16 + 0.62 * grazing * grazing * grazing);
  day = mix(day, vec3(1.0), gleam * exp(-t2 * 0.03));

  /* The beating light. */
  vec3 way = uBeat.xyz - at;
  vec3 round_ = way / vec3(uSpan, mix(1.0, uSpan, 0.3), mix(1.0, uSpan, 0.3));
  float dist = length(way);
  float facing = mix(abs(way.x), abs(way.y), level) / max(dist, 0.001);
  float glow = uBeat.w * (0.25 + 0.75 * facing) / (0.55 + dot(round_, round_));
  float ring = (dist - uShell.x) / (0.30 + 0.06 * uShell.x);
  glow += uBeat.w * uShell.y * exp(-ring * ring) / (1.0 + 0.55 * dist);
  glow *= shade;
  vec3 night = uBase + vec3(0.016, 0.019, 0.026) * (ruling.x * 0.35 + ruling.y) * exp(-at.z * 0.09) * (1.0 - 0.7 * copy);
  night += uBlood * glow * (0.17 + (0.42 * ruling.x + 0.95 * ruling.y) * (1.0 - 0.75 * copy));
  /* Seen once more in the floor. */
  vec2 twin = uEye.xy + vec2(uBeat.x - uStand.x, -uBeat.y - uEye.z) * focal / uBeat.z;
  night += uBlood * ground * uBeat.w * 0.34 * pool(p, twin, vec2(0.42 * uSpan, 0.95) * focal / uBeat.z);

  /* Glass screens stand on both sides. They pass while the visitor walks. */
  float first = floor(uStand.y / STEP);
  for (int i = int(min(uTime, 0.0)); i < 4; i++) {
    float k = first + 4.0 - float(i);
    float gz = (k + 0.98) * STEP - uStand.y;
    float gt = gz / focal;
    vec2 g = vec2(uStand.x + d.x * gt, uEye.z + d.y * gt);
    float side = mod(k, 2.0) * 2.0 - 1.0;
    float inner = uSize.x * (0.52 + 0.10 * mod(k, 3.0));
    float px = uPixel * gt;
    float x = g.x * side;
    float y = g.y;
    float seen = step(gt, t) * smoothstep(0.25, 0.9, gz);
    float inside = smoothstep(inner - px, inner + px, x) * smoothstep(0.10 - px, 0.10 + px, y) * (1.0 - smoothstep(2.12 - px, 2.12 + px, y)) * seen;
    float edge = min(abs(x - inner), min(abs(y - 2.12), abs(y - 0.10)));
    float rim = inside * (1.0 - smoothstep(px * 0.6 + 0.006, px * 1.8 + 0.012, edge));
    float sheen = 0.5 + 0.5 * sin((x + y * 0.55) * 2.6 + k);
    float band = inside * slab(y - 1.32, 0.09, px + 0.002);
    float lamp = lit(gz);
    day = mix(day, vec3(0.985, 0.992, 1.0), inside * (0.20 + 0.18 * sheen) * lamp);
    day = mix(day, vec3(0.62, 0.72, 0.86), band * 0.20 + rim * 0.55);
    vec3 toGlow = uBeat.xyz - vec3(g, gz);
    float caught = uBeat.w / (0.7 + dot(toGlow, toGlow));
    night = mix(night, uBase, inside * 0.22);
    night += uBlood * caught * (inside * 0.05 * sheen + rim * 0.75 + band * 0.12) + vec3(0.03, 0.035, 0.045) * rim * exp(-gz * 0.12);
  }

  float open_ = mix(lit(at.z), on, panel);
  /* Between day and night light spills a little way over the edge. */
  float under = smoothstep(-uPixel, uPixel, p.y - uDay.x);
  float above = smoothstep(-uPixel, uPixel, uDay.y - p.y);
  float spill = 0.20 * exp(-max(uDay.x - p.y, 0.0) * 7.0) * (1.0 - under) * step(-1.5, uDay.x);
  spill += 0.20 * exp(-max(p.y - uDay.y, 0.0) * 7.0) * (1.0 - above) * step(uDay.y, 1.5);
  /* By day the beat still colours the paper around it. */
  vec3 warmed = day * mix(vec3(1.0), uBlood / max(max(uBlood.r, uBlood.g), uBlood.b), sat(glow * 0.30) * (1.0 - 0.6 * copy));
  return mix(night, warmed, open_ * max(under * above, spill * 0.55));
}
`;

export const createHallUniforms = () => ({
  uEye: { value: new Vector4(0.8, -0.14, 1.5, 2) },
  uStand: { value: new Vector2(0, 0) },
  uSize: { value: new Vector2(3.1, 3.1) },
  uFront: { value: 99 },
  uDay: { value: new Vector2(-9, 9) },
  uBeat: { value: new Vector4(0, 1.5, 2.6, 0) },
  uBlood: { value: new Vector3(1, 0.13, 0.16) },
  uShell: { value: new Vector2(0, 0) },
  uSpan: { value: 1 },
  uCopy: { value: new Vector4(0, 0, 0.1, 0.1) },
  uCalm: { value: 0 },
  uCool: { value: 0 },
});
export type HallUniforms = ReturnType<typeof createHallUniforms>;
