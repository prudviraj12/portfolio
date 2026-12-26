/** One fragment shader per picture. Everything is computed, nothing is loaded except the written pages. */

const COMMON = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 uSize;
out vec4 result;
float sat(float x) { return clamp(x, 0.0, 1.0); }
float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 6; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.1; a *= 0.5; }
  return v;
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
/* Film-like response, a slightly darker edge and a little grain. */
void develop(vec3 c, float edge) {
  vec2 v = gl_FragCoord.xy / uSize - 0.5;
  c *= 1.0 - edge * dot(v, v) * 1.6;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  c += (h21(gl_FragCoord.xy) + h21(gl_FragCoord.xy + 71.3) - 1.0) * 0.045;
  result = vec4(c, 1.0);
}
`;

const LAKE = /* glsl */ `
const vec2 SUN = vec2(0.17, 0.115);
const float SHORE = 0.03;
vec3 sky(vec2 p) {
  float y = max(p.y - SHORE, 0.0);
  vec3 c = mix(vec3(1.15, 0.50, 0.11), vec3(0.78, 0.25, 0.14), smoothstep(0.0, 0.19, y));
  c = mix(c, vec3(0.13, 0.13, 0.26), smoothstep(0.12, 0.42, y));
  c = mix(c, vec3(0.05, 0.07, 0.17), smoothstep(0.32, 0.6, y));
  float d = length((p - SUN) * vec2(0.8, 1.15));
  c += vec3(1.0, 0.42, 0.12) * (exp(-d * 5.5) * 0.85 + exp(-d * 19.0) * 1.3);
  /* Long flat clouds, lit from below. */
  float w = fbm(p * vec2(2.1, 11.0) + vec2(3.0, 0.0));
  float cloud = smoothstep(0.47, 0.75, w + 0.18 * smoothstep(0.08, 0.3, y) - 0.1);
  float under = fbm((p - vec2(0.0, 0.018)) * vec2(2.1, 11.0) + vec2(3.0, 0.0));
  vec3 lit = mix(vec3(0.20, 0.11, 0.19), vec3(1.5, 0.55, 0.22), sat((w - under) * 5.0 + 0.35) * exp(-d * 1.7));
  c = mix(c, lit, cloud * 0.8 * smoothstep(0.02, 0.1, y));
  float disc = smoothstep(0.0265, 0.0240, length(p - SUN));
  return mix(c, vec3(7.0, 4.3, 1.9), disc);
}
float ridge(float x, float seed, float high) {
  return SHORE + high * (0.35 + 0.9 * fbm(vec2(x * 2.4 + seed, seed)) - 0.25);
}
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uSize) / uSize.y;
  vec3 c;
  if (p.y > SHORE) {
    c = sky(p);
    vec3 haze = vec3(0.95, 0.38, 0.17);
    c = mix(c, mix(vec3(0.28, 0.11, 0.14), haze, 0.42), smoothstep(0.0, 0.0012, ridge(p.x, 4.0, 0.13) - p.y));
    c = mix(c, mix(vec3(0.13, 0.05, 0.09), haze, 0.2), smoothstep(0.0, 0.0012, ridge(p.x, 9.0, 0.085) - p.y));
    float trees = 0.006 * noise(vec2(p.x * 160.0, 1.0)) + 0.004 * noise(vec2(p.x * 420.0, 3.0));
    c = mix(c, vec3(0.045, 0.02, 0.035), smoothstep(0.0, 0.0012, ridge(p.x, 21.0, 0.045) + trees - p.y));
  } else {
    float far = SHORE - p.y;
    float z = 0.16 / (far + 0.004);
    vec3 sum = vec3(0.0);
    for (int i = 0; i < 12; i++) {
      vec2 q = vec2(p.x * z * 6.0, z * 9.0) + h22(vec2(float(i), 3.0)) * 0.05;
      float e = 0.03;
      float a = fbm(q * vec2(1.0, 2.2));
      vec2 slope = vec2(fbm((q + vec2(e, 0)) * vec2(1.0, 2.2)) - a, fbm((q + vec2(0, e)) * vec2(1.0, 2.2)) - a) / e;
      float reach = 0.030 + far * 0.30;
      slope += (h22(vec2(float(i), 9.0)) - 0.5) * 0.8;
      vec2 m = vec2(p.x + slope.x * reach * 0.34, SHORE + abs(far + slope.y * reach));
      vec3 r = sky(m);
      if (m.y < ridge(m.x, 9.0, 0.085)) r = vec3(0.16, 0.06, 0.09);
      sum += min(r, vec3(3.2, 2.3, 1.2));
    }
    c = sum / 12.0 * mix(vec3(0.80, 0.74, 0.76), vec3(0.34, 0.33, 0.44), smoothstep(0.0, 0.55, far));
    /* The path of the sun, broken into flakes by the waves. */
    float flake = fbm(vec2(p.x * z * 26.0, z * 52.0));
    float path = exp(-abs(p.x - SUN.x) / (0.018 + far * 0.115));
    c += vec3(2.6, 1.05, 0.26) * path * smoothstep(0.50, 0.68, flake) * smoothstep(0.62, 0.02, far);
    c += vec3(0.42, 0.15, 0.04) * path * 0.55;
    c += vec3(0.010, 0.014, 0.030);
  }
  /* Reeds on the near shore, out of focus. */
  for (int i = 0; i < 30; i++) {
    float k = float(i);
    float x = -0.70 + 0.013 * k + 0.03 * h11(k + 2.0);
    float tall = 0.16 + 0.20 * h11(k + 5.0) - 0.009 * k;
    float t = sat((p.y + 0.52) / tall);
    float bend = (h11(k + 8.0) - 0.35) * 0.10 * t * t;
    float d = abs(p.x - x - bend) - 0.0028 * (1.0 - t * 0.75);
    float head = length((p - vec2(x + bend, -0.52 + tall)) * vec2(1.0, 0.24)) - 0.0062;
    if (h11(k + 11.0) > 0.6) d = min(d, head);
    c = mix(c, vec3(0.014, 0.008, 0.014), smoothstep(0.0024, -0.0010, d) * step(p.y, -0.52 + tall + 0.03));
  }
  develop(c * 1.02, 0.55);
}`;

const FOOTBALL = /* glsl */ `
const float PHI = 1.618034;
/* The two closest panels of a truncated icosahedron: x how clearly this panel wins, y 1 on black ones. */
vec2 panels(vec3 n) {
  vec3 a = abs(n);
  float list[17];
  float p = 1.0 / (1.902113 * 2.3274), h = 1.0 / (1.7320508 * 2.2673);
  list[0] = (a.y + PHI * a.z) * p; list[1] = (-a.y + PHI * a.z) * p;
  list[2] = (a.z + PHI * a.x) * p; list[3] = (-a.z + PHI * a.x) * p;
  list[4] = (a.x + PHI * a.y) * p; list[5] = (-a.x + PHI * a.y) * p;
  list[6] = (a.x / PHI + PHI * a.z) * h; list[7] = (-a.x / PHI + PHI * a.z) * h;
  list[8] = (PHI * a.x + a.y / PHI) * h; list[9] = (PHI * a.x - a.y / PHI) * h;
  list[10] = (PHI * a.y + a.z / PHI) * h; list[11] = (PHI * a.y - a.z / PHI) * h;
  list[12] = (a.x + a.y + a.z) * h; list[13] = (-a.x + a.y + a.z) * h;
  list[14] = (a.x - a.y + a.z) * h; list[15] = (a.x + a.y - a.z) * h; list[16] = -1.0;
  float first = -1.0, second = -1.0, black = 0.0;
  for (int i = 0; i < 16; i++) {
    float v = list[i];
    if (v > first) { second = first; first = v; black = i < 6 ? 1.0 : 0.0; }
    else if (v > second) second = v;
  }
  return vec2((first - second) * 2.4, black);
}
const vec3 L = normalize(vec3(-0.72, 0.50, 0.28));
const float CAMERA = 5.4;
vec3 meadow(vec2 p) {
  float y = p.y;
  vec3 c = mix(vec3(0.98, 0.42, 0.11), vec3(0.42, 0.33, 0.26), smoothstep(0.10, 0.62, y));
  c += vec3(1.7, 0.72, 0.16) * exp(-length(p - vec2(-0.30, 0.34)) * 4.6);
  float trees = 0.20 + 0.10 * fbm(vec2(p.x * 2.6 + 4.0, 2.0));
  c = mix(c, mix(vec3(0.050, 0.060, 0.020), vec3(0.62, 0.27, 0.05), exp(-abs(p.x + 0.32) * 4.0)), smoothstep(0.05, -0.05, y - trees));
  for (int i = 0; i < 26; i++) {
    vec2 q = h22(vec2(float(i), 1.7));
    vec2 at = vec2((q.x - 0.5) * 0.95, 0.12 + q.y * 0.26);
    float r = 0.022 + 0.03 * h11(float(i) + 4.0);
    c += vec3(1.0, 0.62, 0.20) * 0.20 * smoothstep(r, r * 0.86, length(p - at)) * (0.4 + h11(float(i) + 9.0));
  }
  return mix(c, vec3(0.075, 0.095, 0.014), smoothstep(0.10, 0.02, y));
}
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uSize) / uSize.y;
  vec3 color = vec3(0.0);
  float left = 1.0;
  /* The ball, found first because grass stands in front of it and behind it. */
  vec3 ro = vec3(0.0, 1.05, -CAMERA), rd = normalize(vec3(p.x, p.y + 0.03, 1.32));
  vec3 centre = vec3(0.12, 0.93, 0.0);
  vec3 oc = ro - centre;
  float b = dot(oc, rd), disc = b * b - dot(oc, oc) + 1.0;
  vec3 ball = vec3(0.0);
  float cover = smoothstep(-0.004, 0.004, disc);
  if (disc > 0.0) {
    vec3 n = normalize(oc + rd * (-b - sqrt(disc)));
    vec3 m = n;
    m.xz = rot(0.62) * m.xz; m.yz = rot(-0.45) * m.yz; m.xy = rot(0.25) * m.xy;
    vec2 k = panels(m);
    float seam = smoothstep(0.030, 0.0, k.x);
    float grit = fbm(m.xy * 9.0 + m.z * 7.0), fine = fbm(m.yz * 46.0 + m.x * 31.0);
    vec3 skin = mix(vec3(0.82, 0.78, 0.70), vec3(0.035, 0.034, 0.038), k.y);
    skin = mix(skin, vec3(0.30, 0.22, 0.12), smoothstep(0.46, 0.76, grit + 0.26 * (0.10 - n.y)) * 0.42);
    skin = mix(skin, skin * 0.55 + 0.05, smoothstep(0.56, 0.68, fine) * 0.35);
    skin *= 1.0 - seam * 0.78;
    /* Every panel is a little cushion. */
    vec3 q = normalize(n + (n - normalize(vec3(n.x, n.y, 0.0) + 1e-3)) * seam * 0.10 + (fine - 0.5) * 0.09);
    float key = sat(dot(q, L) * 0.92 + 0.08);
    float soil = sat(0.62 - n.y * 0.55);
    vec3 light = vec3(2.5, 1.55, 0.72) * key + vec3(0.15, 0.17, 0.23) * sat(0.5 + 0.5 * q.y) + vec3(0.07, 0.11, 0.015) * soil;
    light *= mix(0.32, 1.0, smoothstep(-1.0, -0.25, n.y));
    ball = skin * light;
    ball += vec3(1.0, 0.72, 0.42) * pow(sat(dot(reflect(rd, q), L)), 22.0) * 0.55 * (1.0 - seam);
    ball += vec3(1.2, 0.7, 0.3) * pow(1.0 - sat(-dot(n, rd)), 4.0) * sat(0.5 - n.x) * 0.55;
  }
  /* Rows of grass from the nearest to the farthest. */
  bool passed = false;
  for (int i = 0; i < 92; i++) {
    float z = -3.7 + float(i) * 0.115 + float(i * i) * 0.0009;
    if (z > 0.0 && !passed) { passed = true; color += left * cover * ball; left *= 1.0 - cover; }
    float s = 1.32 / (z + CAMERA);
    float ground = -1.05 * s - 0.03;
    float reach = (p.y - ground) / s;
    if (reach < -0.02 || reach > 0.62) continue;
    float blur = abs(z + 0.4) * 0.0036 + 0.0012;
    float wide = 0.052;
    float x = p.x / s + h11(float(i)) * 3.0;
    float cell = floor(x / wide);
    float patchy = 0.75 + 0.5 * noise(vec2(x * 0.8, z * 0.8));
    for (int k = -3; k <= 3; k++) {
      float id = cell + float(k);
      vec2 r = h22(vec2(id, float(i) + 13.0));
      float tall = (0.17 + 0.27 * r.x * r.x) * patchy;
      float t = max(reach / tall, 0.0);
      if (t > 1.0) continue;
      float lean = (r.y - 0.42) * 0.42 * tall;
      float at = (id + r.y) * wide + lean * t * t * 1.9;
      float half_ = 0.0125 * (1.0 - t * t);
      float d = abs(x - at) - half_;
      float a = smoothstep(blur, -blur * 0.5, d * 1.0) * left;
      if (a < 0.003) continue;
      float back = sat(0.35 + 0.65 * t);
      vec3 blade = mix(vec3(0.006, 0.018, 0.002), vec3(0.085, 0.155, 0.014), back) * (0.5 + 0.9 * r.x);
      blade += vec3(0.90, 0.58, 0.07) * pow(t, 2.4) * 0.62 * exp(-abs(p.x + 0.30) * 1.5) * (0.4 + r.y);
      /* The ball keeps the light off the grass on its right. */
      float shade = smoothstep(1.25, 0.35, length(vec2((x - h11(float(i)) * 3.0 - 0.75) * 0.72, z + 0.15)));
      blade *= 1.0 - 0.72 * shade;
      color += blade * a;
      left -= a;
    }
    if (left < 0.01) break;
  }
  if (!passed) { color += left * cover * ball; left *= 1.0 - cover; }
  color += left * meadow(p);
  color += vec3(0.20, 0.080, 0.016) * exp(-length(p - vec2(-0.40, 0.36)) * 3.4);
  develop(color * 0.95, 0.8);
}`;

const KITES = /* glsl */ `
struct Kite { vec2 at; float size; float turn; vec3 a; vec3 b; float kind; float pull; };
vec4 kite(vec2 p, Kite k) {
  vec2 q = rot(k.turn) * (p - k.at) / k.size;
  q.x /= 0.93;
  float d = (abs(q.x) + abs(q.y) - 1.0) * 0.707;
  float tuft = max(abs(q.x) * 1.5 + (q.y + 0.90) * 0.6 - 0.02, -(q.y + 1.24));
  d = min(d, max(tuft, q.y + 0.94));
  float px = 1.6 / (uSize.y * k.size);
  float a = smoothstep(px, -px, d);
  vec3 c = k.kind < 0.5 ? mix(k.a, k.b, step(0.0, q.x))
         : k.kind < 1.5 ? mix(k.a, k.b, step(q.y, 0.02))
         : k.kind < 2.5 ? mix(k.a, k.b, smoothstep(px, -px, length(q - vec2(0.0, 0.05)) - 0.34))
         : mix(k.a, k.b, step(0.5, fract(q.y * 2.2 + 0.25)));
  if (q.y < -0.93) c = k.b;
  /* Thin paper with the sky behind it, bent over a bow. */
  float bow = q.y - 0.62 * (1.0 - q.x * q.x) + 0.10;
  float spar = min(abs(q.x), abs(bow));
  c *= 0.80 + 0.34 * smoothstep(-0.8, 0.7, q.x * 0.55 + q.y * 0.8);
  c += c * 0.22 * noise(q * 5.0 + k.at * 9.0);
  c = mix(c, c * 0.42, smoothstep(0.022, 0.008, spar) * 0.8);
  return vec4(c, a);
}
vec3 sky(vec2 p) {
  vec3 c = mix(vec3(0.42, 0.62, 0.78), vec3(0.035, 0.16, 0.47), smoothstep(-0.32, 0.5, p.y));
  c = mix(c, vec3(1.0, 0.66, 0.36), smoothstep(-0.10, -0.42, p.y) * 0.75);
  float w = fbm(p * vec2(2.4, 5.2) + vec2(1.2, 4.0));
  float cloud = smoothstep(0.50, 0.78, w) * smoothstep(0.50, 0.05, p.y);
  float light = sat(0.5 + (w - fbm(p * vec2(2.4, 5.2) + vec2(1.26, 3.88))) * 4.0);
  return mix(c, mix(vec3(0.72, 0.76, 0.84), vec3(1.05, 0.99, 0.92), light), cloud * 0.75);
}
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uSize) / uSize.y;
  vec3 c = sky(p);
  Kite ks[7];
  ks[0] = Kite(vec2(0.235, 0.09), 0.016, -0.2, vec3(0.9, 0.7, 0.08), vec3(0.75, 0.08, 0.10), 0.0, 0.2);
  ks[1] = Kite(vec2(-0.27, 0.115), 0.021, 0.35, vec3(0.08, 0.32, 0.62), vec3(0.95, 0.92, 0.86), 1.0, 0.1);
  ks[2] = Kite(vec2(0.055, 0.215), 0.034, 0.10, vec3(0.95, 0.93, 0.88), vec3(0.80, 0.10, 0.32), 1.0, -0.1);
  ks[3] = Kite(vec2(-0.075, 0.045), 0.046, -0.32, vec3(0.05, 0.42, 0.22), vec3(0.95, 0.72, 0.10), 2.0, 0.16);
  ks[4] = Kite(vec2(0.225, 0.315), 0.068, 0.26, vec3(0.32, 0.10, 0.52), vec3(0.95, 0.42, 0.06), 0.0, -0.24);
  ks[5] = Kite(vec2(-0.165, 0.265), 0.128, -0.22, vec3(0.86, 0.06, 0.07), vec3(0.98, 0.70, 0.06), 2.0, 0.10);
  ks[6] = Kite(vec2(0.215, -0.085), 0.098, 0.38, vec3(0.03, 0.38, 0.55), vec3(0.97, 0.90, 0.80), 3.0, -0.06);
  for (int i = 0; i < 7; i++) {
    Kite k = ks[i];
    /* The string runs down to a roof somewhere below the picture. */
    float t = sat((k.at.y - p.y) / (k.at.y + 0.55));
    float x = k.at.x + k.pull * t + 0.05 * sin(t * 3.14159) * sign(k.pull);
    float line = abs(p.x - x);
    c = mix(c, vec3(0.93), step(p.y, k.at.y) * smoothstep(0.0011, 0.0003, line) * (0.25 + 0.35 * k.size / 0.12));
    vec4 v = kite(p, k);
    c = mix(c, mix(v.rgb * 1.12, sky(p), 0.22 * (1.0 - k.size / 0.13)), v.a);
  }
  /* Flat roofs in warm light. Three rows, the far ones paler. */
  for (int row = 0; row < 3; row++) {
    float r = float(row);
    float base = -0.315 - 0.062 * r;
    float wide = 0.115 + 0.055 * r;
    float shift = r * 0.37 + 0.13;
    float id = floor((p.x + shift) / wide);
    float u = fract((p.x + shift) / wide);
    float h = base + (h11(id + r * 17.0) - 0.5) * 0.075;
    float wall = 0.5 + 0.5 * h11(id * 3.1 + r);
    vec3 paint = mix(vec3(0.62, 0.30, 0.15), vec3(0.72, 0.56, 0.36), h11(id + 41.0 * r + 5.0));
    paint = mix(paint, vec3(0.16, 0.38, 0.42), step(0.80, h11(id * 7.0 + r)));
    float lit = u > 0.30 ? 1.0 : 0.36;
    vec3 c2 = paint * lit * (0.80 + 0.3 * wall) * (0.85 + 0.3 * fbm(vec2(p.x, p.y) * 24.0));
    float parapet = smoothstep(0.010, 0.0085, abs(p.y - h + 0.006));
    c2 = mix(c2, paint * 1.12 * (0.6 + 0.4 * lit), parapet);
    vec2 cell = vec2(fract((p.x + shift) / 0.030), fract((h - p.y) / 0.046));
    float hole = step(0.30, cell.x) * step(cell.x, 0.72) * step(0.38, cell.y) * step(cell.y, 0.80);
    hole *= step(0.014, h - p.y) * step(0.35, h21(floor(vec2((p.x + shift) / 0.030, (h - p.y) / 0.046)) + r));
    c2 = mix(c2, vec3(0.085, 0.075, 0.085), hole * 0.85);
    /* Water tanks and stair rooms. */
    float top = h;
    float room = step(0.52, u) * step(u, 0.86) * step(0.45, h11(id * 5.0 + r));
    if (room > 0.5) top += 0.034;
    float tank = step(abs(u - 0.22), 0.055 * 0.115 / wide * 1.6);
    float rounded_ = 0.030 - 0.0045 * smoothstep(0.6, 1.0, abs(u - 0.22) / (0.055 * 0.115 / wide * 1.6));
    bool hasTank = h11(id * 9.0 + r) > 0.4 && tank > 0.5 && p.y > h && p.y < h + rounded_;
    float mask = smoothstep(0.0008, -0.0008, p.y - top);
    if (room > 0.5 && p.y > h) c2 = paint * 0.92 * (u > 0.60 ? 1.05 : 0.5);
    if (hasTank) { mask = 1.0; c2 = mix(vec3(0.03), vec3(0.20, 0.17, 0.15), smoothstep(0.3, 0.9, (u - 0.22) * 8.0 + 0.5)) * (0.8 + 0.4 * step(0.5, fract((p.y - h) * 160.0))); }
    float haze = 0.40 - 0.19 * r;
    c = mix(c, mix(c2 * 0.80, vec3(0.86, 0.60, 0.40), haze), mask);
  }
  develop(c * 0.80, 0.4);
}`;

const CAKE = /* glsl */ `
const float TOP = 1.16;
float smin(float a, float b, float k) { float h = sat(0.5 + 0.5 * (b - a) / k); return mix(b, a, h) - k * h * (1.0 - h); }
float cylinder(vec3 p, float r, float h, float e) {
  vec2 d = vec2(length(p.xz) - r + e, abs(p.y) - h + e);
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - e;
}
const int CANDLES = 5;
vec3 candle(int i) {
  float a = float(i) * 1.2566 + 0.35;
  return vec3(cos(a) * 0.62, TOP + 0.34, sin(a) * 0.62);
}
/* x distance, y material: 0 table, 1 plate, 2 cream, 3 sponge, 4 cherry, 5 candle, 6 chocolate */
vec2 map(vec3 p) {
  vec2 best = vec2(p.y + 0.10, 0.0);
  float plate = cylinder(p - vec3(0, -0.045, 0), 1.72, 0.055, 0.05);
  plate = max(plate, -(length((p - vec3(0, 2.55, 0)) * vec3(1, 1, 1)) - 2.62));
  if (plate < best.x) best = vec2(plate, 1.0);
  float a = atan(p.z, p.x), r = length(p.xz);
  float body = cylinder(p - vec3(0, TOP * 0.5, 0), 1.22, TOP * 0.5, 0.07);
  body -= 0.006 * sin(p.y * 46.0) * smoothstep(1.0, 1.2, r);
  if (body < best.x) best = vec2(body, 2.0);
  /* Chocolate runs over the edge in uneven drops. */
  float run = 0.24 + 0.15 * sin(a * 9.0) + 0.10 * sin(a * 23.0 + 1.0) + 0.07 * sin(a * 5.0 + 2.0);
  float glaze = cylinder(p - vec3(0, TOP + 0.02 - run * 0.5, 0), 1.262, run * 0.5 + 0.022, 0.05);
  glaze = max(glaze, -(cylinder(p - vec3(0, TOP - 1.0, 0), 1.205, 1.0, 0.05)));
  if (glaze < best.x) best = vec2(glaze * 0.75, 6.0);
  /* Piped cream around the rim, a cherry on every second one. */
  float n = 14.0, w = 6.283185 / n;
  float id = floor(a / w + 0.5);
  float b = a - id * w;
  vec3 q = vec3(cos(b) * r - 1.02, p.y - TOP - 0.055, sin(b) * r);
  float swirl = atan(q.z, q.x) * 5.0 + q.y * 30.0;
  float piped = (length(q * vec3(1.0, 0.85, 1.0)) - (0.150 - 0.35 * max(q.y, 0.0)) - 0.010 * sin(swirl)) * 0.6;
  if (piped < best.x) best = vec2(piped, 2.0);
  if (mod(id, 2.0) < 0.5) {
    float cherry = length(q - vec3(0.0, 0.165, 0.0)) - 0.088;
    if (cherry < best.x) best = vec2(cherry, 4.0);
  }
  for (int i = 0; i < CANDLES; i++) {
    vec3 c = p - candle(i);
    float d = cylinder(c, 0.038, 0.36, 0.012);
    if (d < best.x) best = vec2(d, 5.0 + 0.1 * float(i));
    d = cylinder(c - vec3(0, 0.39, 0), 0.007, 0.045, 0.003);
    if (d < best.x) best = vec2(d, 7.0);
  }
  return best;
}
vec3 normal(vec3 p) {
  vec2 e = vec2(0.0012, 0);
  return normalize(vec3(map(p + e.xyy).x - map(p - e.xyy).x, map(p + e.yxy).x - map(p - e.yxy).x, map(p + e.yyx).x - map(p - e.yyx).x));
}
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uSize) / uSize.y;
  vec3 ro = vec3(0.35, 3.05, -6.4), to = vec3(0.0, 0.92, 0.0);
  vec3 f = normalize(to - ro), s = normalize(cross(vec3(0, 1, 0), f)), u = cross(f, s);
  vec3 rd = normalize(f * 1.62 + s * p.x + u * p.y);
  float t = 3.0, id = -1.0;
  for (int i = 0; i < 150; i++) {
    vec2 h = map(ro + rd * t);
    if (h.x < 0.0008 * t) { id = h.y; break; }
    t += h.x * 0.85;
    if (t > 14.0) break;
  }
  /* A dark room with a string of small lights, far out of focus. */
  vec3 c = vec3(0.020, 0.010, 0.008) + vec3(0.10, 0.035, 0.012) * exp(-length(p - vec2(0.0, 0.10)) * 3.0);
  for (int i = 0; i < 17; i++) {
    float k = float(i);
    vec2 at = vec2(-0.46 + k * 0.060, 0.36 + 0.055 * sin(k * 0.75) + 0.02 * h11(k));
    float r = 0.024 + 0.008 * h11(k + 3.0);
    vec3 tone = mix(vec3(1.0, 0.45, 0.14), vec3(1.0, 0.70, 0.35), h11(k + 6.0));
    float d = length(p - at);
    c += tone * (0.16 * smoothstep(r, r * 0.88, d) + 0.05 * smoothstep(r * 0.88, r, d) * smoothstep(r * 1.03, r, d));
  }
  if (id >= 0.0 && t < 14.0) {
    vec3 q = ro + rd * t, n = normal(q);
    vec3 skin = vec3(0.13, 0.055, 0.026);
    float gloss = 0.10, power = 24.0;
    if (id < 0.5) {
      float grain = fbm(vec2(q.x * 1.2, q.z * 15.0));
      skin = mix(vec3(0.090, 0.035, 0.016), vec3(0.22, 0.095, 0.042), grain);
      gloss = 0.35; power = 60.0;
    } else if (id < 1.5) { skin = vec3(0.62, 0.60, 0.58); gloss = 0.6; power = 90.0; }
    else if (id < 2.5) {
      skin = vec3(0.92, 0.80, 0.64);
      if (q.y > TOP - 0.01 && length(q.xz) < 0.98) {
        /* Sprinkles. */
        vec2 g = q.xz * 13.0, cell = floor(g);
        vec2 r = h22(cell);
        vec2 l = rot(r.x * 6.28) * (fract(g) - 0.5 - (r - 0.5) * 0.4);
        float d = length(vec2(max(abs(l.x) - 0.20, 0.0), l.y)) - 0.075;
        vec3 tone = r.y < 0.25 ? vec3(0.85, 0.10, 0.22) : r.y < 0.5 ? vec3(0.95, 0.62, 0.08) : r.y < 0.75 ? vec3(0.10, 0.45, 0.62) : vec3(0.18, 0.52, 0.20);
        skin = mix(skin, tone, step(0.35, h21(cell + 4.0)) * smoothstep(0.03, 0.0, d));
      }
    } else if (id < 4.5) { skin = vec3(0.50, 0.012, 0.022); gloss = 1.0; power = 70.0; }
    else if (id < 5.9) {
      int k = int(floor((id - 5.0) * 10.0 + 0.5));
      vec3 l = q - candle(k);
      vec3 tone = k == 0 ? vec3(0.82, 0.16, 0.26) : k == 1 ? vec3(0.14, 0.46, 0.66) : k == 2 ? vec3(0.92, 0.62, 0.12) : k == 3 ? vec3(0.24, 0.52, 0.28) : vec3(0.52, 0.26, 0.62);
      skin = mix(tone, vec3(0.94, 0.88, 0.80), step(0.55, fract(l.y * 7.0 + atan(l.z, l.x) / 6.2832)));
      skin += vec3(1.8, 0.75, 0.24) * smoothstep(0.10, 0.36, l.y);
    } else if (id < 6.5) { skin = vec3(0.060, 0.022, 0.012); gloss = 1.1; power = 46.0; }
    else skin = vec3(0.01);
    c = skin * vec3(0.022, 0.018, 0.026) * (0.6 + 0.4 * n.y);
    /* A lamp in the next room keeps the side of the cake readable. */
    vec3 lamp = normalize(vec3(-0.62, 0.34, -0.72));
    c += skin * vec3(0.62, 0.36, 0.17) * 0.62 * sat((dot(n, lamp) + 0.15) / 1.15);
    c += vec3(0.8, 0.5, 0.25) * pow(sat(dot(reflect(rd, n), lamp)), power) * gloss * 0.25;
    for (int i = 0; i < CANDLES; i++) {
      vec3 at = candle(i) + vec3(0, 0.52, 0) , l = at - q;
      float d2 = dot(l, l);
      l /= sqrt(d2);
      float shade = 1.0, m = 0.05;
      float far = sqrt(d2);
      for (int k = 0; k < 22; k++) {
        float h = map(q + n * 0.012 + l * m).x;
        shade = min(shade, sat(0.5 + 9.0 * h / m));
        m += clamp(h, 0.03, 0.25);
        if (m > far - 0.18) break;
      }
      shade = max(shade, 0.10);
      float wrap = sat((dot(n, l) + 0.28) / 1.28);
      vec3 light = vec3(1.0, 0.50, 0.18) * 1.12 / (0.35 + d2);
      c += skin * light * wrap * shade;
      c += light * pow(sat(dot(reflect(rd, n), l)), power) * gloss * shade;
    }
    c *= 0.65 + 0.35 * sat(map(q + n * 0.12).x / 0.12);
  }
  /* Flames, drawn along the ray so that they glow into the room. */
  for (int i = 0; i < CANDLES; i++) {
    vec3 at = candle(i) + vec3(0.006 * sin(float(i) * 4.0), 0.50, 0);
    float along = dot(at - ro, rd);
    if (along > t + 0.1) continue;
    vec3 near = ro + rd * along - at;
    vec2 q = vec2(dot(near, s), near.y);
    float w = 0.046 * sqrt(sat((q.y + 0.10) / 0.10)) * sat((0.17 - q.y) / 0.22);
    float body = smoothstep(0.012, -0.012, abs(q.x) - w) * step(-0.10, q.y) * step(q.y, 0.17);
    vec3 fire = mix(vec3(1.2, 0.34, 0.05), vec3(4.2, 2.9, 1.3), smoothstep(0.15, -0.02, q.y + abs(q.x) * 1.4));
    fire = mix(vec3(0.10, 0.22, 0.9), fire, smoothstep(-0.10, -0.045, q.y));
    c = mix(c, fire, body);
    c += vec3(1.0, 0.42, 0.11) * (0.0075 / (dot(q, q) + 0.006) * 0.16 + 0.10 * exp(-length(q) * 3.2));
  }
  develop(c * 1.5, 0.6);
}`;

const RAIN = /* glsl */ `
/* A street at night, far behind the glass. Lights are discs whose size depends on the focus. */
vec3 street(vec2 p, float focus) {
  vec3 c = mix(vec3(0.006, 0.011, 0.028), vec3(0.030, 0.016, 0.020), smoothstep(0.5, -0.4, p.y));
  c += vec3(0.17, 0.062, 0.022) * exp(-abs(p.y + 0.14) * 7.0);
  for (int i = 0; i < 78; i++) {
    float k = float(i);
    vec2 q = h22(vec2(k, 7.3));
    /* Windows above, cars and shop signs in a band below. */
    bool high = i < 36;
    vec2 at = high ? vec2((q.x - 0.5) * 0.95, 0.02 + q.y * 0.42) : vec2((q.x - 0.5) * 1.05, -0.32 + q.y * 0.27);
    float r = mix(0.010, high ? 0.027 : 0.046, focus) * (0.65 + 0.7 * h11(k + 1.0));
    float pick = h11(k + 20.0);
    vec3 tone = high ? mix(vec3(1.0, 0.50, 0.16), vec3(0.95, 0.74, 0.46), pick)
      : pick < 0.36 ? vec3(1.0, 0.055, 0.030) : pick < 0.64 ? vec3(1.0, 0.60, 0.20) : pick < 0.78 ? vec3(0.05, 0.80, 0.36) : pick < 0.9 ? vec3(0.09, 0.32, 1.0) : vec3(1.0, 0.13, 0.42);
    float d = length(p - at);
    float disc = smoothstep(r, r * mix(0.30, 0.90, focus), d);
    float rim = 1.0 + 0.45 * smoothstep(r * 0.72, r * 0.94, d);
    c += tone * disc * rim * mix(1.6, high ? 0.17 : 0.42, focus) * (0.45 + h11(k + 9.0));
  }
  return c;
}
/* The bead of water that covers a point: offset from its middle in radii, and its size. */
vec4 best;
void bead(vec2 p, vec2 at, vec2 radius) {
  vec2 d = (p - at) / radius;
  float s = dot(d, d);
  if (s < best.w) best = vec4(d, max(radius.x, radius.y), s);
}
void beads(vec2 p, float size, float seed, float chance, float big) {
  vec2 i = floor(p / size);
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 c = i + vec2(x, y), r = h22(c + seed);
      if (h21(c + seed * 3.1) > chance) continue;
      float rad = size * big * (0.35 + 0.65 * r.x * r.x);
      vec2 at = (c + 0.5 + (r - 0.5) * 0.55) * size;
      /* Heavier ones sag a little. */
      vec2 d = p - at;
      at.x += d.y * 0.18 * (r.y - 0.5);
      bead(p, at, rad * vec2(0.93, d.y > 0.0 ? 1.18 : 0.98));
    }
}
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uSize) / uSize.y;
  best = vec4(0.0, 0.0, 0.0, 1.0);
  float clear_ = 0.0;
  float wide = 0.118, column = floor(p.x / wide);
  for (int k = -1; k <= 1; k++) {
    float id = column + float(k), r = h11(id + 4.0);
    if (r > 0.8) continue;
    float end = -0.40 + 0.72 * h11(id + 31.0);
    float x = (id + 0.5 + (h11(id + 8.0) - 0.5) * 0.5) * wide + 0.009 * sin(p.y * 15.0 + id * 5.0) + 0.003 * sin(p.y * 47.0 + id);
    float d = p.x - x;
    if (p.y > end) {
      clear_ = max(clear_, smoothstep(0.0125, 0.0085, abs(d)) * smoothstep(1.0, 0.3, (p.y - end) / 0.8));
      /* What a running drop leaves behind. */
      float step_ = 0.021, j = floor(p.y / step_);
      for (int m = -1; m <= 1; m++) {
        float q = j + float(m), h = h21(vec2(q, id));
        if (h > 0.62 * exp(-(p.y - end) * 1.1)) continue;
        bead(p, vec2(x + (h - 0.3) * 0.008, (q + 0.5) * step_), vec2(0.0030 + 0.0050 * h, 0.0040 + 0.0062 * h));
      }
    }
    vec2 at = vec2((id + 0.5 + (h11(id + 8.0) - 0.5) * 0.5) * wide + 0.009 * sin(end * 15.0 + id * 5.0) + 0.003 * sin(end * 47.0 + id), end);
    float rad = 0.0150 + 0.0070 * h11(id + 14.0);
    bead(p, at, rad * vec2(p.y > end ? mix(1.0, 0.62, sat((p.y - end) / (rad * 2.4))) : 1.0, p.y > end ? 2.1 : 1.05));
  }
  if (best.w >= 1.0) beads(p, 0.075, 3.0, 0.46, 0.27);
  if (best.w >= 1.0 && clear_ < 0.5) beads(p, 0.030, 9.0, 0.50, 0.27);
  if (best.w >= 1.0 && clear_ < 0.5) beads(p, 0.0125, 15.0, 0.55, 0.27);
  /* Breath on the glass, wiped away where water ran. */
  float mist = (0.55 + 0.45 * fbm(p * 4.0)) * (1.0 - 0.85 * clear_);
  vec3 c = street(p, 1.0) * mix(1.12, 0.92, mist) + vec3(0.017, 0.016, 0.021) * mist;
  float cover = smoothstep(1.0, 0.90, best.w);
  if (cover > 0.0) {
    vec2 d = best.xy;
    float r = length(d);
    vec3 n = normalize(vec3(d * 0.94, sqrt(max(1.0 - 0.88 * r * r, 0.02))));
    /* A drop is a small wide-angle lens: the whole street stands upside down in it. */
    vec2 look = vec2(p.x * 0.35 - d.x * 0.42, -0.06 - d.y * 0.36);
    vec3 inside = street(look, 0.42) * 1.25;
    /* Total reflection darkens its edge, mostly at the top. The bottom gathers light. */
    inside *= mix(1.0, 0.10, smoothstep(0.62, 1.0, r) * sat(0.62 + 0.55 * d.y));
    inside += vec3(0.42, 0.24, 0.12) * smoothstep(0.45, 0.95, r) * sat(-d.y) * 0.55;
    inside += vec3(1.0, 0.92, 0.82) * smoothstep(0.17, 0.05, length(d - vec2(-0.34, 0.42))) * 0.75 * step(0.0045, best.z);
    c = mix(c, inside, cover);
  }
  develop(c * 1.35, 0.6);
}`;

/** A page on a desk, seen by a phone camera held above it. */
const desk = ({
  page,
  turn,
  centre = [0, 0],
  distance = 4.6,
  tilt = 0.24,
  wood,
  pen = null,
  book = false,
  curl = 0.05,
}) => /* glsl */ `
uniform sampler2D uPage;
const vec2 PAGE = vec2(${page.join(', ')});
const float TURN = ${turn.toFixed(4)};
const vec3 L = normalize(vec3(-0.62, 0.55, 0.72));
vec2 toPage(vec2 q) { return rot(TURN) * q; }
float lift(vec2 q) {
  vec2 a = toPage(q);
  ${
    book
      ? /* glsl */ `float x = a.x + PAGE.x * 0.5;
  return 0.055 + 0.30 * (x > 0.0 ? sin(min(x, 0.5) * 3.14159) * exp(-x * 1.5) * 1.35 : sin(min(-x, 0.5) * 3.14159) * exp(x * 1.5) * 1.35);`
      : /* glsl */ `vec2 e = a / PAGE * 2.0;
  float corner = sat(e.x * 0.7 - e.y * 0.75 - 0.62);
  float other = sat(-e.x * 0.7 + e.y * 0.75 - 0.80);
  return ${curl.toFixed(3)} * (0.12 + corner * corner * 3.2 + other * other * 2.0 + 0.12 * sin(a.x * 3.0 + a.y * 2.0));`
  }
}
float sheet(vec2 a, vec2 half_) { vec2 d = abs(a) - half_; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
vec3 surface(vec2 q) {
  ${
    wood
      ? /* glsl */ `q = rot(0.10) * q;
  float plank = floor(q.y / 0.62);
  q.x += h11(plank) * 5.0;
  float grain = fbm(vec2(q.x * 1.3, q.y * 17.0 + 2.2 * fbm(q * vec2(1.6, 5.0))));
  float pores = noise(vec2(q.x * 26.0, q.y * 340.0));
  vec3 c = mix(vec3(${wood[0].join(', ')}), vec3(${wood[1].join(', ')}), grain);
  c *= 0.86 + 0.2 * pores * grain + 0.10 * h11(plank + 3.0);
  float gap = abs(fract(q.y / 0.62) - 0.5) * 0.62;
  return c * mix(1.0, 0.25, smoothstep(0.302, 0.309, gap));`
      : /* glsl */ `return vec3(0.115, 0.135, 0.165) * (0.75 + 0.5 * fbm(q * 90.0)) * (0.9 + 0.2 * noise(q * 3.0));`
  }
}
${
  pen
    ? /* glsl */ `
/* x distance to the pen, y height above the desk, z position along it, w across */
vec4 pencil(vec2 q) {
  vec2 a = vec2(${pen.from.join(', ')}), b = vec2(${pen.to.join(', ')});
  vec2 d = normalize(b - a), r = q - a;
  float along = dot(r, d), across = dot(r, vec2(-d.y, d.x)), len = length(b - a);
  float rad = 0.052 * mix(0.18, 1.0, smoothstep(0.0, 0.17, along)) * (along > len * 0.62 ? 1.12 : 1.0);
  return vec4(max(abs(across) - rad, max(-along, along - len)), sqrt(max(rad * rad - across * across, 0.0)), along / len, across / rad);
}`
    : ''
}
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uSize) / uSize.y;
  vec3 ro = vec3(${centre[0].toFixed(3)}, ${(centre[1] - distance * Math.sin(tilt)).toFixed(3)}, ${(distance * Math.cos(tilt)).toFixed(3)});
  vec3 f = normalize(vec3(${centre[0].toFixed(3)}, ${centre[1].toFixed(3)}, 0.0) - ro), s = vec3(1, 0, 0), u = cross(s, f);
  vec3 rd = normalize(f * 1.9 + s * p.x - u * p.y * -1.0);
  float t = -ro.z / rd.z;
  vec2 q = ro.xy + rd.xy * t;
  vec2 flat_ = q;
  for (int i = 0; i < 9; i++) { t = (lift(q) - ro.z) / rd.z; q = ro.xy + rd.xy * t; }
  vec2 half_ = PAGE * 0.5;
  vec2 a = toPage(q);
  ${book ? 'float d = sheet(a + vec2(PAGE.x * 0.5, 0.0), vec2(PAGE.x, PAGE.y * 0.5));' : 'float d = sheet(a, half_);'}
  float soft = 0.0016;
  float on = smoothstep(soft, -soft, d);
  float defocus = abs(t - ${(distance * 1.0).toFixed(3)}) * 1.6;

  /* The desk with the shadow of the paper on it. */
  vec2 b = toPage(flat_ - L.xy / L.z * -0.030);
  ${book ? 'float under = sheet(b + vec2(PAGE.x * 0.5, 0.0), vec2(PAGE.x, PAGE.y * 0.5));' : 'float under = sheet(b, half_);'}
  float shade = 1.0 - 0.72 * smoothstep(0.085, -0.03, under) - 0.18 * smoothstep(0.30, 0.0, under);
  vec3 table = surface(flat_) * shade;

  /* The paper itself. */
  float e = 0.004;
  vec3 n = normalize(vec3(lift(q - vec2(e, 0)) - lift(q + vec2(e, 0)), lift(q - vec2(0, e)) - lift(q + vec2(0, e)), 2.0 * e));
  vec2 uv = a / PAGE + 0.5;
  ${book ? 'if (uv.x < 0.0) uv.x += 1.0;' : ''}
  float fibre = fbm(a * 190.0) - 0.5;
  n = normalize(n + vec3(fibre, fbm(a * 170.0 + 9.0) - 0.5, 0.0) * 0.055);
  vec3 ink = textureGrad(uPage, uv, dFdx(a / PAGE) * (1.0 + defocus), dFdy(a / PAGE) * (1.0 + defocus)).rgb;
  float key = sat(dot(n, L)) / L.z;
  vec3 paper = ink * (0.90 + 0.05 * fibre) * mix(0.42, 1.0, key);
  ${book ? 'paper *= mix(0.34, 1.0, smoothstep(0.0, 0.16, abs(a.x + PAGE.x * 0.5)));' : ''}
  paper *= 1.0 - 0.25 * smoothstep(0.012, 0.0, -d);
  vec3 c = mix(table, paper, on);
  ${
    pen
      ? /* glsl */ `
  vec4 w = pencil(flat_ + rd.xy / rd.z * -0.05);
  float cast_ = pencil(flat_ - L.xy / L.z * -0.055).x;
  c *= 1.0 - 0.62 * smoothstep(0.045, -0.02, cast_);
  if (w.x < 0.003) {
    vec3 across = normalize(vec3(-normalize(vec2(${pen.to.join(', ')}) - vec2(${pen.from.join(', ')})).yx * vec2(-1.0, 1.0) * -w.w, sqrt(max(1.0 - w.w * w.w, 0.0))));
    vec3 body = w.z < 0.055 ? vec3(0.55, 0.50, 0.42) : w.z > 0.62 ? vec3(0.012, 0.030, 0.16) : vec3(0.030, 0.075, 0.34);
    if (abs(w.z - 0.62) < 0.012 || w.z > 0.975) body = vec3(0.62, 0.60, 0.56);
    vec3 light = body * (0.22 + 1.05 * sat(dot(across, L)));
    light += vec3(1.0) * pow(sat(dot(normalize(L - rd), across)), 70.0) * 0.75 + vec3(0.09) * smoothstep(0.55, 0.62, w.w) * smoothstep(0.80, 0.70, w.w);
    if (w.z > 0.66 && w.z < 0.95 && abs(w.w) < 0.24) light = vec3(0.68, 0.66, 0.62) * (0.45 + 0.6 * sat(1.0 - abs(w.w) * 4.0));
    c = mix(c, light, smoothstep(0.003, -0.001, w.x));
  }`
      : ''
  }
  /* Daylight from a window on the left, broken by its frame. */
  vec2 g = rot(0.42) * flat_;
  float bars = smoothstep(0.02, 0.16, abs(g.x + 0.55)) * 0.16 + 0.84;
  float fall = mix(1.18, 0.62, sat(0.5 + dot(flat_, vec2(0.24, -0.20))));
  c *= vec3(1.0, 0.975, 0.93) * bars * fall;
  develop(c * 0.92, 0.42);
}`;

const WHITEBOARD = /* glsl */ `
uniform sampler2D uPage;
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uSize) / uSize.y;
  /* Standing a little to the left of the board. */
  vec3 ro = vec3(-0.75, -0.12, 3.35), to = vec3(0.02, -0.02, 0.0);
  vec3 f = normalize(to - ro), s = normalize(cross(f, vec3(0.012, 1, 0))), u = cross(s, f);
  vec3 rd = normalize(f * 2.02 + s * p.x + u * p.y);
  float t = -ro.z / rd.z;
  vec2 q = (ro + rd * t).xy;
  vec2 half_ = vec2(1.0, 0.75) * 0.965;
  vec2 d = abs(q) - half_;
  float edge = max(d.x, d.y);
  vec3 wall = vec3(0.55, 0.53, 0.47) * (0.88 + 0.16 * fbm(q * 34.0)) * (1.0 - 0.55 * smoothstep(0.16, 0.0, sheetShadow(q, half_)));
  vec3 c = wall;
  if (edge < 0.0) {
    vec2 uv = q / half_ * 0.5 + 0.5;
    vec3 ink = texture(uPage, uv).rgb;
    c = ink * vec3(0.80, 0.815, 0.80);
    c *= 1.0 - 0.32 * smoothstep(0.05, 0.0, -d.y) * step(0.0, q.y) - 0.20 * smoothstep(0.03, 0.0, -d.x);
    /* Two tube lights in the smooth surface. */
    vec3 r = reflect(rd, normalize(vec3(0.006 * sin(q.x * 5.0), 0.010 * sin(q.y * 4.0 + q.x * 2.0), 1.0)));
    vec2 k = r.xy / r.z;
    for (int i = 0; i < 2; i++) {
      vec2 l = rot(0.10) * (k - vec2(0.66 + 0.0 * float(i), 0.215 + 0.115 * float(i)));
      float tube = max(abs(l.x) - 0.17, 0.0);
      c += vec3(0.95, 1.0, 0.98) * 0.62 * exp(-(tube * tube * 260.0 + l.y * l.y * 1900.0));
      c += vec3(0.95, 1.0, 0.98) * 0.09 * exp(-(tube * tube * 26.0 + l.y * l.y * 130.0));
    }
  } else if (edge < 0.036) {
    float across = edge / 0.036;
    c = vec3(0.48, 0.49, 0.50) * (0.62 + 0.75 * pow(sin(across * 3.14159), 0.7)) * (0.95 + 0.1 * noise(q * vec2(4.0, 300.0)));
    c *= 1.0 - 0.6 * smoothstep(0.10, 0.0, across);
  }
  /* The tray with two markers. */
  float tray = q.y + half_.y + 0.030;
  if (tray < 0.0 && tray > -0.060 && abs(q.x) < 0.72) c = mix(vec3(0.24), vec3(0.62, 0.63, 0.64), smoothstep(-0.060, -0.010, tray));
  for (int i = 0; i < 3; i++) {
    vec2 m = q - vec2(-0.30 + 0.235 * float(i), -half_.y - 0.012);
    vec3 tone = i == 0 ? vec3(0.030, 0.055, 0.36) : i == 1 ? vec3(0.52, 0.025, 0.04) : vec3(0.02, 0.24, 0.09);
    if (abs(m.x) < 0.092 && abs(m.y) < 0.0135) {
      float k = m.y / 0.0135;
      vec3 body = m.x > 0.028 ? tone : vec3(0.72);
      c = body * (0.35 + 0.8 * sqrt(max(1.0 - k * k, 0.0))) + vec3(0.35) * smoothstep(0.16, 0.0, abs(k - 0.42));
    }
  }
  c *= mix(0.80, 1.10, sat(0.55 + dot(p, vec2(0.35, 0.55))));
  develop(c * 1.02, 0.5);
}`;

const scene = (width, height, body, paper = false) => ({
  size: [width, height],
  fragment: COMMON + body,
  paper,
});

export const SCENES = {
  lake: scene(1600, 1200, LAKE),
  whiteboard: scene(
    1600,
    1200,
    WHITEBOARD.replace(
      'void main()',
      'float sheetShadow(vec2 q, vec2 h) { vec2 d = abs(q - vec2(0.03, -0.05)) - h; return length(max(d, 0.0)); }\nvoid main()',
    ),
    true,
  ),
  football: scene(1200, 1600, FOOTBALL),
  notes: scene(
    1200,
    1600,
    desk({
      page: ['1.5', '2.0'],
      turn: -0.055,
      centre: [0.03, 0.02],
      distance: 4.5,
      wood: [
        ['0.105', '0.046', '0.020'],
        ['0.36', '0.185', '0.085'],
      ],
    }),
    true,
  ),
  kites: scene(1200, 1600, KITES),
  'question-paper': scene(
    1200,
    1600,
    desk({
      page: ['1.5', '2.0'],
      turn: 0.085,
      centre: [0.05, 0.0],
      distance: 4.55,
      wood: [
        ['0.15', '0.085', '0.045'],
        ['0.47', '0.30', '0.165'],
      ],
      pen: { from: ['0.16', '-0.94'], to: ['0.92', '-0.18'] },
      curl: 0.035,
    }),
    true,
  ),
  cake: scene(1200, 1600, CAKE),
  textbook: scene(
    1200,
    1600,
    desk({ page: ['1.5', '2.0'], turn: 0.045, centre: [-0.06, 0.05], distance: 4.0, book: true }),
    true,
  ),
  rain: scene(1200, 1600, RAIN),
  diagram: scene(
    1600,
    1200,
    desk({
      page: ['2.4', '1.8'],
      turn: 0.06,
      centre: [0.0, 0.0],
      distance: 3.35,
      wood: [
        ['0.12', '0.06', '0.03'],
        ['0.40', '0.22', '0.11'],
      ],
      pen: { from: ['-0.62', '-0.60'], to: ['0.35', '-0.93'] },
      curl: 0.02,
    }),
    true,
  ),
};
