import { Vector2, Vector4 } from 'three';

/** What the phone, the photographs and the room behind them know about each other. One object, shared by reference. */
export const createLight = () => ({
  /** The screen of the phone in the window: centre and half size, with the origin in the middle and 1 at the top. */
  uPortal: { value: new Vector4(0, 0, 0.001, 0.001) },
  /** Cosine and sine of its turn, and the radius of its corners. */
  uPortalTurn: { value: new Vector4(1, 0, 0.001, 0) },
  /** 0 the room is only seen through the phone, 1 the visitor stands in it. */
  uInside: { value: 0 },
  /** Warm light where the memories are, cool light where the notes are. */
  uWarm: { value: 0 },
  uCool: { value: 0 },
  /** The archive closes. Where, and how far. */
  uSeal: { value: 0 },
  uSealAt: { value: new Vector2() },
  /** The room goes dark for the next project. */
  uLate: { value: 0 },
});
export type Light = ReturnType<typeof createLight>;

export const ROUNDED = /* glsl */ `
float rounded(vec2 p, vec2 size, float r) {
  vec2 q = abs(p) - size * 0.5 + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
`;

/** How much of the room can be seen at this place in the window. */
export const PORTAL = /* glsl */ `
uniform vec4 uPortal;
uniform vec4 uPortalTurn;
uniform float uInside;
float portal(vec2 p, float soft) {
  vec2 q = p - uPortal.xy;
  q = vec2(q.x * uPortalTurn.x + q.y * uPortalTurn.y, q.y * uPortalTurn.x - q.x * uPortalTurn.y);
  float d = rounded(q, uPortal.zw * 2.0, uPortalTurn.z);
  return max(uInside, 1.0 - smoothstep(-soft, soft, d));
}
`;

/**
 * Deep lavender, lit from the upper left through large sheets of glass that hang behind each other. Farther sheets
 * are softer and pass more slowly. Bright values stay below #5a4896, against which the quiet text still has 4.6 to 1.
 */
export const ROOM = /* glsl */ `
${ROUNDED}
${PORTAL}
uniform float uWarm;
uniform float uCool;
uniform float uSeal;
uniform vec2 uSealAt;
uniform float uLate;

/* x: inside the sheet, y: its lit edge. One sheet in every cell of an endless column. */
vec2 sheet(vec2 p, float rate, float cell, float seed, float soft) {
  p += uPointer * rate * -0.09;
  float y = p.y - uScroll * 2.0 * rate;
  float id = floor(y / cell);
  vec2 h = hash22(vec2(id + 3.0, seed));
  vec2 size = vec2(mix(0.8, 1.5, h.y), cell * 0.74);
  vec2 q = vec2(p.x - (h.x * 1.7 - 0.85) * uAspect, (fract(y / cell) - 0.5) * cell);
  q = rot2(0.16) * q;
  float d = rounded(q, size, 0.07);
  float inside = 1.0 - smoothstep(-soft, soft, d);
  /* Light enters at the upper left edge and thins out across the sheet. */
  float across = sat(0.5 + (q.y * 0.8 / size.y - q.x * 0.6 / size.x));
  float edge = exp(-abs(d + soft) / (soft * 0.9)) * (0.25 + 0.75 * across * across);
  return vec2(inside * (0.35 + 0.65 * across), edge);
}

vec3 backdrop(vec2 uv, vec2 p) {
  float sway = sin(uTime * 0.09) * 0.05;
  vec2 far = sheet(p, 0.13, 1.9, 1.0, 0.075);
  vec2 mid = sheet(p + vec2(0.3, 0.7), 0.26, 2.3, 5.0, 0.034);
  vec2 near = sheet(p + vec2(-0.5, 0.2), 0.42, 2.7, 9.0, 0.013);
  float key = pool(p, vec2(-0.62 * uAspect + sway, 1.05), vec2(1.55, 1.25));

  /* Outside, where the phone lies: the same glass, hardly lit. */
  vec3 night = mix(vec3(0.036, 0.030, 0.062), vec3(0.062, 0.050, 0.108), uv.y);
  night += vec3(0.30, 0.24, 0.52) * (far.x * 0.07 + mid.x * 0.06 + mid.y * 0.08 + near.y * 0.07) * (0.35 + key);

  vec3 room = mix(vec3(0.098, 0.072, 0.190), vec3(0.180, 0.138, 0.330), uv.y * 0.75 + 0.25 * noise(p * 0.8 + 4.0));
  room += vec3(0.56, 0.46, 0.92) * key * 0.23;
  room += vec3(0.55, 0.47, 0.90) * (far.x * 0.085 + far.y * 0.05 + mid.x * 0.07 + mid.y * 0.12);
  room += vec3(0.62, 0.55, 0.95) * (near.x * 0.045 + near.y * 0.15);
  float low = 0.55 + 0.45 * noise(vec2(p.y * 1.3 - uScroll * 0.6, 2.0));
  room += vec3(0.62, 0.27, 0.42) * pool(p, vec2(-uAspect * 0.92, -0.18 - sway), vec2(0.95, 1.05)) * uWarm * 0.36 * low;
  room += vec3(0.20, 0.36, 0.78) * pool(p, vec2(uAspect * 0.92, -0.08 + sway), vec2(0.95, 1.05)) * uCool * 0.34 * low;
  room += vec3(0.42, 0.46, 0.95) * pool(p, uSealAt, vec2(0.62, 0.52)) * uSeal * 0.30;
  room = mix(room, vec3(0.046, 0.036, 0.082) + room * 0.16, uLate);

  return mix(night, min(room, vec3(0.40, 0.33, 0.66)), portal(p, 0.012));
}
`;
