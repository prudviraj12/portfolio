'use client';

import { Backdrop } from '@/stage/Backdrop';

/**
 * A study at night. While the book is closed the visitor sees across the desk to the shelves behind it. When it is
 * opened they lean over it, and the desk fills the window.
 */
const FRAGMENT = /* glsl */ `
uniform float uNear;   /* 0 looks at the shelves, 1 down at the desk */
uniform float uEdge;   /* where the desk ends and the room begins */
uniform vec3 uBook;    /* middle of the book, and half its height */

vec3 cloth(float k) {
  return k < 0.26 ? vec3(0.095, 0.205, 0.155)
    : k < 0.46 ? vec3(0.250, 0.100, 0.085)
    : k < 0.64 ? vec3(0.225, 0.165, 0.090)
    : k < 0.82 ? vec3(0.085, 0.120, 0.190)
    : vec3(0.330, 0.300, 0.235);
}

/* One wall of books, far enough away to be out of focus. */
vec3 shelves(vec2 q, float blur) {
  const float ROW = 0.60;
  float row = floor(q.y / ROW);
  float up = fract(q.y / ROW) * ROW;
  const float CELL = 0.072;
  float x = q.x / CELL + row * 7.3;
  float i = floor(x);
  /* Widths differ, because every border is moved a little. */
  float border = i + 0.42 * (hash21(vec2(i, row)) - 0.5) + 0.21;
  if (x < border) { i -= 1.0; border = i + 0.42 * (hash21(vec2(i, row)) - 0.5) + 0.21; }
  float next = i + 1.0 + 0.42 * (hash21(vec2(i + 1.0, row)) - 0.5) + 0.21;
  float across = (x - border) / (next - border);
  float seed = hash21(vec2(i, row + 31.0));
  float tall = 0.33 + 0.155 * hash21(vec2(i, row + 11.0)) + 0.03 * step(0.9, seed);
  vec3 wood = vec3(0.080, 0.052, 0.034);
  vec3 dark = vec3(0.012, 0.014, 0.012);
  float gap = step(0.93, hash21(vec2(floor(i / 3.0), row + 71.0)));
  float book = (1.0 - gap) * smoothstep(blur, -blur, up - tall - 0.03) * smoothstep(0.03 - blur, 0.03 + blur, up);
  float soft = blur / CELL * 1.2;
  float body = smoothstep(0.0, 0.12 + soft, across) * smoothstep(1.0, 0.88 - soft, across);
  vec3 spine = cloth(fract(seed * 7.7)) * (0.35 + 0.75 * sin(3.1416 * clamp(across * 0.86 + 0.02, 0.0, 1.0)));
  /* Bands of foil. */
  float at = (up - 0.03) / tall;
  float bands = smoothstep(blur * 2.4, 0.0, abs(at - 0.82) - 0.008) + smoothstep(blur * 2.4, 0.0, abs(at - 0.16) - 0.008);
  spine += vec3(0.30, 0.26, 0.16) * bands * step(0.4, fract(seed * 13.0)) * 0.55;
  vec3 color = mix(dark, spine, book * body);
  float board = smoothstep(0.03 + blur, 0.03 - blur, up);
  color = mix(color, wood * (0.7 + 0.5 * smoothstep(0.0, 0.03, up)), board);
  /* Each shelf throws a shadow on the books below. */
  color *= mix(1.0, 0.45, smoothstep(0.36, 0.60, up) * (1.0 - board));
  return color;
}

vec3 backdrop(vec2 uv, vec2 p) {
  vec2 lamp = vec2(uAspect * 0.93, 0.70);
  vec3 color = vec3(0.0);
  float near = uNear;
  if (p.y > uEdge - 0.02 && near < 0.999) {
    vec2 q = p * 1.06 + uPointer * 0.018 + vec2(0.0, 0.36 + near * 0.5);
    float light = pool(p, vec2(uAspect * 0.62, 0.42), vec2(1.15, 0.95));
    color = shelves(q, 0.0075) * (0.16 + 1.55 * light);
    color += vec3(0.105, 0.074, 0.036) * light * 0.55;
    /* A window of quiet for the words on the left. */
    color *= mix(1.0, 0.46, smoothstep(0.15 * uAspect, -0.45 * uAspect, p.x));
  }
  float desk = smoothstep(uEdge + 0.004, uEdge - 0.004, p.y);
  if (desk > 0.0) {
    /* Seen flat across, then from above. */
    float down = max(uEdge - p.y, 0.0);
    float away = 1.0 / (down * 1.5 + 0.16);
    vec2 across = vec2(p.x * away * 0.62, away * 1.2);
    vec2 at = mix(across, vec2(p.x, -p.y) * 0.9 + 1.7, smoothstep(0.2, 1.0, near));
    float grain = noise(vec2(at.x * 1.7 + 3.0, at.y * 34.0));
    float rings = noise(vec2(at.x * 0.55, at.y * 5.2));
    float fine = noise(vec2(at.x * 7.0, at.y * 160.0));
    vec3 wood = mix(vec3(0.115, 0.066, 0.040), vec3(0.235, 0.142, 0.086), 0.5 * grain + 0.35 * rings + 0.15 * fine);
    float shine = mix(
      pool(p, vec2(uAspect * 0.60, uEdge - 0.16), vec2(0.95, 0.22)) * 0.9,
      pool(p, vec2(-0.30, 0.34), vec2(1.45, 1.15)) * 1.0, near);
    vec3 top = wood * (0.30 + 1.05 * shine) + vec3(0.16, 0.115, 0.060) * shine * 0.22;

    /* A writing mat of green leather lies under the open book. */
    vec2 m = abs(p - uBook.xy) - vec2(uBook.z * 1.78, uBook.z * 1.10);
    float mat_ = length(max(m, 0.0)) + min(max(m.x, m.y), 0.0) - 0.02;
    float laid = near * smoothstep(0.003, -0.003, mat_);
    float hide = noise(p * 120.0) * 0.6 + noise(p * 57.0) * 0.4;
    vec3 leather = vec3(0.046, 0.128, 0.096) * (0.72 + 0.42 * hide) * (0.40 + 0.95 * shine);
    float stitch = stroke(mat_ + 0.032, 1.4) * step(0.42, fract((abs(m.x) > abs(m.y) ? p.y : p.x) * 34.0));
    leather += vec3(0.20, 0.22, 0.15) * stitch * (0.35 + shine);
    top *= 1.0 - near * 0.55 * smoothstep(0.07, 0.0, mat_) * step(0.0, mat_);
    top = mix(top, leather, laid);
    color = mix(color, top, desk);
  }
  /* The lamp itself is outside of the picture. Only its warmth comes in. */
  color += vec3(0.115, 0.078, 0.034) * exp(-length((p - lamp) * vec2(0.8, 1.0)) * 1.7) * (1.0 - near);
  vec2 corner = uv - 0.5;
  color *= 1.0 - 0.95 * dot(corner, corner);
  return color;
}
`;

export function Study({ uniforms }: { uniforms: Record<string, { value: unknown }> }) {
  return <Backdrop name="study" fragment={FRAGMENT} uniforms={uniforms} />;
}
