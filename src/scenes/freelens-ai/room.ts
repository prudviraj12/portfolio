import { Vector2, Vector4 } from 'three';

/** What the page tells the room. `Backdrop` needs the same object for its whole life. */
export function createRoom() {
  return {
    /** xy the light in the middle, z how much of it reaches the air, w how much escapes between the shells. */
    uLamp: { value: new Vector4(0, 0, 0, 0) },
    /** A second light, far behind everything. xy place, z strength, w size. */
    uFar: { value: new Vector4(0, 0, 0, 1) },
    /** x floors that hold what is stored, y how far they have been passed. */
    uStores: { value: new Vector2(0, 0) },
    /** Darkness for the end of the page. */
    uNight: { value: 0 },
  };
}
export type Room = ReturnType<typeof createRoom>;

/**
 * Dark air with something in it. Light is only ever seen where there is haze, and the haze has holes, so nowhere does
 * it become an even wash of violet. Everything here is soft and painted at half size.
 */
export const ROOM = /* glsl */ `
uniform vec4 uLamp;
uniform vec4 uFar;
uniform vec2 uStores;
uniform float uNight;

/* One floor of a store that reaches to the horizon. Each cell holds something or nothing. */
vec3 storey(vec2 p, float height, float horizon, vec3 tone, float seed) {
  float down = horizon - p.y;
  float t = height / max(down, 0.012);
  vec2 at = vec2(p.x * t * 1.35, t * 1.8 + uStores.y * 1.6);
  vec2 cell = floor(at);
  vec2 q = abs(fract(at) - 0.5);
  float near = clamp(t * 0.055, 0.02, 0.5);
  float plate = (1.0 - smoothstep(0.34 - near, 0.36 + near, q.x)) * (1.0 - smoothstep(0.26 - near, 0.28 + near, q.y));
  float full = hash21(cell + seed);
  float lit = smoothstep(0.52, 1.0, full) + 0.16;
  lit *= 0.75 + 0.25 * sin(uTime * 0.5 + full * 40.0);
  float fog = exp(-t * 0.30) * smoothstep(0.012, 0.10, down);
  return tone * plate * lit * fog;
}

vec3 backdrop(vec2 uv, vec2 p) {
  vec2 q = p - uLamp.xy;
  float d = length(q);
  vec2 way = q / max(d, 0.001);
  /* Two sheets of haze at different distances. They pass each other when the page moves. */
  float back = clouds(p * vec2(0.9, 1.25) + vec2(uTime * 0.012, -uScroll * 0.55));
  float front = clouds(p * vec2(1.7, 2.3) + vec2(11.0 - uTime * 0.02, 5.0 - uScroll * 1.5));
  float haze = smoothstep(0.26, 0.86, back * 0.62 + front * 0.38);

  vec3 c = uBase * (0.9 + 0.5 * haze);
  c += vec3(0.020, 0.012, 0.052) * smoothstep(0.35, 0.9, back);

  /* The light in the middle and the shafts that leave it. */
  float fall = exp(-d * 1.55);
  float shafts = noise(way * 3.1 + vec2(uTime * 0.05, 3.0)) * noise(way * 7.3 - vec2(uTime * 0.04, 1.0));
  c += vec3(0.215, 0.105, 0.66) * fall * (0.16 + 0.95 * haze) * uLamp.z;
  c += vec3(0.44, 0.26, 1.0) * smoothstep(0.10, 0.52, shafts) * exp(-d * 0.95) * smoothstep(0.12, 0.42, d) * (0.45 + 0.55 * haze) * uLamp.w;

  /* Far away and out of focus: another light, and the haze in front of it. */
  vec2 f = (p - uFar.xy) / uFar.w;
  float glow = exp(-dot(f, f) * 1.4);
  c += mix(vec3(0.10, 0.05, 0.36), vec3(0.30, 0.17, 0.74), glow) * glow * (0.10 + 0.90 * smoothstep(0.30, 0.80, back)) * uFar.z;

  if (uStores.x > 0.002) {
    float horizon = 0.34;
    vec3 floors = storey(p, 0.30, horizon, vec3(0.34, 0.24, 0.80), 3.0);
    floors += storey(p, 0.74, horizon, vec3(0.62, 0.42, 1.0), 17.0);
    floors += storey(vec2(p.x, 2.0 * horizon - p.y), 0.52, horizon, vec3(0.20, 0.14, 0.52), 31.0);
    float line = exp(-abs(p.y - horizon) * 7.0) * exp(-p.x * p.x * 0.5);
    c += (floors * (0.55 + 0.6 * haze) + vec3(0.13, 0.07, 0.36) * line) * uStores.x;
  }

  /* The corners are further from every light. */
  float edge = dot(p / vec2(uAspect, 1.0), p / vec2(uAspect, 1.0));
  c *= 1.0 - 0.30 * smoothstep(0.7, 2.0, edge);
  return mix(c, uBase, uNight);
}
`;
