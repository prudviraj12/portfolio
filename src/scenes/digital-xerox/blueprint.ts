import { Vector2, type Vector3, Vector4 } from 'three';

/**
 * The room: cobalt drafting film with the press drawn on it. Fine lines, wheels with their centre lines, the web of
 * paper that runs from one to the next, marks for the printer, and a screen of ink dots. All of it lies behind text, so
 * no line is ever brighter than what a pale letter needs to stay readable.
 */
export const BLUEPRINT = /* glsl */ `
uniform float uDeep;     /* 0 is daylight, 1 the inside of the machine */
uniform vec4 uTone;      /* ink dots: direction, start, strength */
uniform vec4 uCast;      /* soft shadow of the sheet: centre and half its size */
uniform vec2 uCastTurn;  /* its roll, and its strength */
uniform vec4 uGlow;      /* light: centre, reach, strength */
uniform vec4 uPress;     /* where the press stands: centre, half its size */
uniform float uLines;

const float BAND = 2.5;

vec3 wheelIn(float band) {
  float side = mod(band, 2.0) < 1.0 ? 1.0 : -1.0;
  float size = 0.52 + 0.34 * hash21(vec2(band, 4.0));
  return vec3(side * uAspect * (0.52 + 0.22 * hash21(vec2(band, 9.0))), (band + 0.5) * BAND, size);
}
/* Distance to a line between two points, and how far along it. */
vec2 along(vec2 q, vec2 a, vec2 b) {
  vec2 d = b - a;
  float t = clamp(dot(q - a, d) / dot(d, d), 0.0, 1.0);
  return vec2(length(q - a - d * t), t * length(d));
}
/* The web leaves one wheel on its outside and meets the next one there. */
float web(vec2 q, vec3 a, vec3 b) {
  vec2 d = normalize(b.xy - a.xy);
  vec2 n = vec2(-d.y, d.x) * sign(b.x - a.x);
  return stroke(along(q, a.xy + n * a.z, b.xy - n * b.z).x, 1.4);
}
float dashed(float d, float at, float width) {
  float k = fract(at / 0.115);
  return stroke(d, width) * max(step(k, 0.56), step(0.70, k) * step(k, 0.80));
}

vec3 backdrop(vec2 uv, vec2 p) {
  vec3 ground = mix(vec3(0.114, 0.247, 0.820), vec3(0.050, 0.118, 0.460), uDeep);
  /* One light from the upper left, like on every sheet. */
  float day = pool(p, vec2(-uAspect * 0.55, 0.9), vec2(1.9, 1.5));
  float dusk = smoothstep(0.7, 2.3, length(p - vec2(-uAspect * 0.3, 0.5)));
  ground *= 1.0 + day * (0.05 + 0.16 * uDeep) - dusk * (0.05 + 0.24 * uDeep);

  /* Dots of ink, each with one tone taken at its middle. They swing round the window as the page goes on. */
  vec2 far = p + uPointer * 0.012;
  mat2 turn = rot2(0.35);
  const float CELL = 0.0556;
  vec2 cell = floor(turn * (far + vec2(0.0, -uScroll * 0.16)) / CELL);
  vec2 inside = turn * (far + vec2(0.0, -uScroll * 0.16)) / CELL - cell - 0.5;
  vec2 middle = (cell + 0.5) * CELL * turn + vec2(0.0, uScroll * 0.16);
  float tone = clamp(dot(middle, uTone.xy) * 0.5 - uTone.z, 0.0, 1.0);
  float r = sqrt(tone) * 0.6;
  float soft = uPixel / CELL * 0.9;
  float dots = (1.0 - smoothstep(r - soft, r + soft, length(inside))) * step(0.03, r) * uTone.w;
  vec3 color = mix(ground, ground * vec3(0.69, 0.67, 0.75), dots);

  /* Drafting film. It moves more slowly than the page. */
  vec2 film = p - vec2(0.0, uScroll * 0.7) + uPointer * 0.02;
  vec2 fine = abs(fract(film / 0.1 - 0.5) - 0.5) * 0.1;
  vec2 wide = abs(fract(film / 0.5 - 0.5) - 0.5) * 0.5;
  float lines = 0.16 * max(stroke(fine.x, 0.2), stroke(fine.y, 0.2)) + 0.20 * max(stroke(wide.x, 0.4), stroke(wide.y, 0.4));

  /* Printer's marks where some of the wide lines cross. */
  vec2 knot = floor(film / 0.5 + 0.5);
  vec2 k = film - knot * 0.5;
  float mark = step(0.80, hash21(knot + 3.7));
  float ring = stroke(length(k) - 0.030, 0.9) + stroke(k.x, 0.7) * step(abs(k.y), 0.055) + stroke(k.y, 0.7) * step(abs(k.x), 0.055);
  lines += mark * ring * 0.8;

  /* The press itself, drawn large and further away. */
  vec2 q = p - vec2(0.0, uScroll * 1.1) + uPointer * 0.045;
  float band = floor(q.y / BAND);
  vec3 wheel = wheelIn(band);
  vec2 d = q - wheel.xy;
  float away = length(d), round = away - wheel.z;
  float spin = uScroll * 1.4 / wheel.z;
  float angle = atan(d.y, d.x) + (wheel.x > 0.0 ? spin : -spin);
  float tick = abs(fract(angle * 57.2958 / 6.0) - 0.5) * 6.0 / 57.2958 * away;
  float drawing = stroke(round, 1.6) + 0.7 * stroke(round + 0.035, 0.7) + 0.8 * stroke(away - wheel.z * 0.3, 0.9);
  drawing += 0.7 * stroke(tick, 0.7) * step(0.012, round) * step(round, 0.045);
  drawing += 0.6 * stroke(abs(fract(angle * 0.95493) - 0.5) / 0.95493 * away, 0.7) * step(wheel.z * 0.3, away) * step(round, -0.12);
  drawing += 0.7 * (dashed(d.x, d.y + 9.0, 0.6) * step(abs(d.y), wheel.z + 0.16) + dashed(d.y, d.x + 9.0, 0.6) * step(abs(d.x), wheel.z + 0.16));
  drawing += web(q, wheelIn(band - 1.0), wheel) + web(q, wheel, wheelIn(band + 1.0));
  lines += drawing * 0.85;
  color += vec3(0.055, 0.072, 0.105) * min(lines, 1.0) * uLines;

  /* Light that the lamp throws, and the shadow under the sheet that lies nearest. */
  vec2 g = (p - uGlow.xy) / vec2(uGlow.z, uGlow.z * 0.55);
  color += vec3(0.42, 0.46, 0.40) * uGlow.w * exp(-dot(g, g));
  vec2 s = rot2(uCastTurn.x) * (p - uCast.xy);
  vec2 e = abs(s) - uCast.zw;
  float shade = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0);
  color *= 1.0 - uCastTurn.y * smoothstep(0.16, -0.10, shade);
  vec2 f = (p - uPress.xy) / max(uPress.zw, 0.001);
  color *= 1.0 - 0.42 * exp(-dot(f, f) * 1.6);
  return color;
}
`;

export const blueprintUniforms = () => ({
  uDeep: { value: 0 },
  uTone: { value: new Vector4(0.62, -0.75, 0.06, 1) },
  uCast: { value: new Vector4(0, 0, 0.1, 0.1) },
  uCastTurn: { value: new Vector2(0, 0) },
  uGlow: { value: new Vector4(0, 0, 1, 0) },
  uPress: { value: new Vector4(0, -9, 1, 1) },
  uLines: { value: 1 },
});

/** The same cobalt as in the picture, for sheets that are so far away that the air colours them. */
export const airAt = (deep: number, target: Vector3): Vector3 =>
  target.set(0.114 + (0.05 - 0.114) * deep, 0.247 + (0.118 - 0.247) * deep, 0.82 + (0.46 - 0.82) * deep);
