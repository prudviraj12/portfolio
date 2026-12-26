/**
 * Every silhouette the metal can take, as a GLSL distance function body.
 * Each entry defines `float map(vec3 p)`. Coordinates: x right, y up, z towards the camera.
 * Keep features thicker than about 0.05 so they survive the smooth volume sampling.
 */
export const SHAPES = {
  /** Home. One strand of metal, thin at the neck and heavy at the base, looped through itself. */
  idle: /* glsl */ `
vec3 curve(float t) {
  float r = 0.600 + 0.262 * cos(3.0 * t);
  return vec3(cos(2.0 * t) * r, sin(2.0 * t) * r * 1.02, 0.36 * sin(3.0 * t));
}
float map(vec3 p) {
  const int N = 300;
  const float K = 23.0;
  float acc = 0.0;
  for (int i = 0; i < N; i++) {
    float t = 6.2831853 * float(i) / float(N);
    vec3 c = curve(t);
    vec3 T = normalize(curve(t + 0.01) - curve(t - 0.01));
    vec3 U = normalize(cross(T, vec3(0.013, 0.021, 1.0)));
    vec3 V = cross(T, U);
    vec3 X = cos(t + 0.2) * U + sin(t + 0.2) * V;
    vec3 Y = -sin(t + 0.2) * U + cos(t + 0.2) * V;
    vec3 q = p - c;
    float swell = sin(t + 0.6);
    float d = sdEllipsoid(vec3(dot(q, X), dot(q, Y), dot(q, T)),
                          vec3(0.205 * (1.0 + 0.40 * swell), 0.084 * (1.0 + 0.24 * swell), 0.17));
    acc += exp(-K * d);
  }
  return -log(acc / 9.0) / K;
}`,

  /** Monogram. Two letters drawn as one continuous stroke. */
  pr: /* glsl */ `
float map(vec3 p) {
  vec2 q = p.xy;
  float d = 1e3;
  d = min(d, sdSegment(q, vec2(-0.86, -0.62), vec2(-0.86, 0.62)));
  d = min(d, sdSegment(q, vec2(-0.86, 0.62), vec2(-0.48, 0.62)));
  d = min(d, sdSegment(q, vec2(-0.86, -0.04), vec2(-0.48, -0.04)));
  d = min(d, sdHalfArc(q, vec2(-0.48, 0.29), 0.33));
  float r = 1e3;
  r = min(r, sdSegment(q, vec2(0.12, -0.62), vec2(0.12, 0.62)));
  r = min(r, sdSegment(q, vec2(0.12, 0.62), vec2(0.50, 0.62)));
  r = min(r, sdSegment(q, vec2(0.12, -0.04), vec2(0.50, -0.04)));
  r = min(r, sdHalfArc(q, vec2(0.50, 0.29), 0.33));
  r = min(r, sdSegment(q, vec2(0.42, -0.04), vec2(0.86, -0.62)));
  float a = tube(d, p.z, 0.128, 0.82);
  float b = tube(r, p.z, 0.128, 0.82);
  return smin(a, b, 0.10);
}`,

  /** Projects. Six separate plates that read as one cube. Faces are slightly domed to hold light. */
  cube: /* glsl */ `
float plate(vec3 p) {
  float dome = 0.075 * (1.0 - sat(dot(p.xy, p.xy) / 0.62));
  float d2 = sdRect(p.xy, vec2(0.560), 0.085);
  return extrude(d2, p.z - dome * 0.5, 0.055 + dome * 0.5, 0.045) * 0.94;
}
float map(vec3 p) {
  float d = plate(vec3(p.x, p.y, abs(p.z) - 0.630));
  d = min(d, plate(vec3(p.x, p.z, abs(p.y) - 0.630)));
  d = min(d, plate(vec3(p.z, p.y, abs(p.x) - 0.630)));
  return min(d, sdBox(p, vec3(0.52), 0.06));
}`,

  /** Skills. One core, six satellites, liquid necks between them. */
  nodes: /* glsl */ `
float node(vec3 p, vec3 c, float r) {
  float s = length(p - c) - r;
  float rod = sdCapsule(p, vec3(0.0), c, 0.046);
  return smin(s, rod, 0.12);
}
float map(vec3 p) {
  float d = length(p) - 0.30;
  d = smin(d, node(p, vec3(0.80, 0.34, 0.12), 0.185), 0.14);
  d = smin(d, node(p, vec3(-0.70, 0.52, -0.18), 0.165), 0.14);
  d = smin(d, node(p, vec3(0.14, 0.88, -0.10), 0.135), 0.14);
  d = smin(d, node(p, vec3(-0.40, -0.80, 0.14), 0.175), 0.14);
  d = smin(d, node(p, vec3(0.62, -0.62, -0.20), 0.150), 0.14);
  d = smin(d, node(p, vec3(-0.90, -0.18, 0.24), 0.130), 0.14);
  return d;
}`,

  /** Achievements. */
  trophy: /* glsl */ `
float map(vec3 p) {
  vec3 q = p;
  float bowl = sdEllipsoid(q - vec3(0.0, 0.50, 0.0), vec3(0.50, 0.74, 0.50));
  bowl = smax(bowl, q.y - 0.86, 0.05);
  float hollow = sdEllipsoid(q - vec3(0.0, 0.62, 0.0), vec3(0.40, 0.62, 0.40));
  bowl = smax(bowl, -hollow, 0.05);
  float lip = length(vec2(length(q.xz) - 0.435, q.y - 0.85)) - 0.052;
  float d = smin(bowl, lip, 0.07);
  vec3 h = vec3(abs(q.x) - 0.52, q.y - 0.44, q.z);
  float handle = length(vec2(length(h.xy * vec2(1.0, 0.86)) - 0.255, h.z)) - 0.056;
  d = smin(d, handle, 0.06);
  d = smin(d, sdCapsule(q, vec3(0.0, -0.20, 0.0), vec3(0.0, -0.62, 0.0), 0.078), 0.16);
  d = smin(d, length(q - vec3(0.0, -0.36, 0.0)) - 0.125, 0.06);
  d = smin(d, sdCyl(q - vec3(0.0, -0.70, 0.0), 0.30, 0.065, 0.045), 0.09);
  d = min(d, sdCyl(q - vec3(0.0, -0.87, 0.0), 0.42, 0.085, 0.045));
  return d;
}`,

  /** Education. A book lying open, tilted towards the reader. */
  book: /* glsl */ `
float map(vec3 p) {
  p.yz = rot2(0.86) * p.yz;
  p.y += 0.12;
  float u = clamp(abs(p.x) / 0.98, 0.0, 1.0);
  float arch = 0.44 * pow(u + 0.004, 0.46) * (1.0 - 0.72 * u);
  float top = p.y - arch;
  float bottom = -(p.y - arch * 0.34 + 0.055);
  float side = abs(p.x) - 0.94;
  float ends = abs(p.z) - 0.66;
  float pages = smax(smax(top, bottom, 0.04), smax(side, ends, 0.04), 0.05) * 0.72;
  float ub = clamp(abs(p.x) / 1.04, 0.0, 1.0);
  float cover = abs(p.y - 0.30 * pow(ub + 0.004, 0.5) * (1.0 - 0.78 * ub) * 0.42 + 0.125) - 0.034;
  cover = smax(cover, smax(abs(p.x) - 1.02, abs(p.z) - 0.735, 0.04), 0.03) * 0.8;
  float gutter = length(vec2(p.x, p.y - 0.10)) - 0.045;
  pages = smax(pages, -gutter, 0.06);
  return min(pages, cover);
}`,

  /** Coding. */
  brackets: /* glsl */ `
float map(vec3 p) {
  vec2 q = vec2(abs(p.x), p.y);
  float d = min(sdSegment(q, vec2(0.52, 0.52), vec2(0.98, 0.0)), sdSegment(q, vec2(0.98, 0.0), vec2(0.52, -0.52)));
  float slash = sdSegment(p.xy, vec2(0.20, 0.70), vec2(-0.20, -0.70));
  return min(tube(d, p.z, 0.125, 0.78), tube(slash, p.z, 0.112, 0.78));
}`,

  /** Contact. */
  envelope: /* glsl */ `
float map(vec3 p) {
  float dome = 0.085 * (1.0 - sat(dot(p.xy * vec2(1.0, 1.45), p.xy * vec2(1.0, 1.45)) / 1.05));
  p.z -= p.z > 0.0 ? dome : -dome;
  float body = sdBox(p, vec3(0.98, 0.66, 0.115), 0.07) * 0.95;
  float flap = sdTriangle(p.xy, vec2(-0.93, 0.62), vec2(0.93, 0.62), vec2(0.0, -0.13)) - 0.02;
  float lid = extrude(flap, p.z - 0.115, 0.075, 0.045);
  float groove = min(sdSegment(vec2(abs(p.x), p.y), vec2(0.10, -0.09), vec2(0.98, -0.66)), 1.0) - 0.022;
  body = smax(body, -max(groove, 0.075 - p.z), 0.045);
  return smin(body, lid, 0.03);
}`,

  /** OPD Triage Assistant. One algebraic surface, creased only at the cleft. The first-order distance is enough here. */
  heart: /* glsl */ `
float body(vec3 p) {
  vec3 q = vec3(p.x / 0.82, (p.y + 0.06) / 0.84, p.z / 0.77);
  float a = dot(q.xy, q.xy) + 1.85 * q.z * q.z - 1.0;
  return a - pow(q.x * q.x + 0.12 * q.z * q.z + 0.0004, 1.0 / 3.0) * q.y;
}
float map(vec3 p) {
  const vec2 e = vec2(0.006, 0.0);
  vec3 g = vec3(body(p + e.xyy) - body(p - e.xyy), body(p + e.yxy) - body(p - e.yxy), body(p + e.yyx) - body(p - e.yyx)) / 0.012;
  return max(body(p) / max(length(g), 0.6), -0.40);
}`,

  /** Gallery Organizer. A phone with two loose prints behind it. */
  phone: /* glsl */ `
float map(vec3 p) {
  float body = extrude(sdRect(p.xy, vec2(0.43, 0.88), 0.13), p.z - 0.10, 0.075, 0.045);
  float glass = 0.030 * sat(1.0 - dot(p.xy / vec2(0.40, 0.85), p.xy / vec2(0.40, 0.85)));
  float screen = extrude(sdRect(p.xy, vec2(0.365, 0.815), 0.085), p.z - 0.19 - glass, 0.05, 0.02);
  body = smax(body, -screen, 0.025);
  vec3 a = p - vec3(-0.56, 0.22, -0.14);
  a.xy = rot2(0.24) * a.xy;
  a.z -= 0.22 * a.x * a.x - 0.12 * a.y * a.y;
  float pa = sdBox(a, vec3(0.36, 0.44, 0.042), 0.035) * 0.9;
  vec3 b = p - vec3(0.58, -0.16, -0.16);
  b.xy = rot2(-0.20) * b.xy;
  b.z -= 0.20 * b.x * b.x - 0.16 * b.y * b.y;
  float pb = sdBox(b, vec3(0.34, 0.42, 0.042), 0.035) * 0.9;
  return min(body, min(pa, pb));
}`,

  /** Freelens AI. A shell with openings around a solid core. */
  core: /* glsl */ `
float map(vec3 p) {
  vec3 q = p * 4.6;
  float g = (sin(q.x) * cos(q.y) + sin(q.y) * cos(q.z) + sin(q.z) * cos(q.x)) / 4.6;
  float shell = abs(length(p) - 0.80) - 0.085;
  shell = smax(shell, abs(g) - 0.105, 0.07);
  float inner = length(p) - 0.40;
  return smin(shell, inner, 0.05);
}`,

  /** Ledgerly. A coin with a raised rupee mark. */
  coin: /* glsl */ `
float map(vec3 p) {
  float r = length(p.xy);
  float disc = extrude(r - 0.90, p.z, 0.095, 0.03);
  float field = 0.028 * (1.0 - sat(r * r / 0.55));
  float recess = extrude(r - 0.745, abs(p.z) - 0.12 - field, 0.055, 0.025);
  disc = smax(disc, -recess, 0.03);
  vec2 q = p.xy * vec2(p.z < 0.0 ? -1.0 : 1.0, 1.0);
  float m = sdSegment(q, vec2(-0.32, 0.42), vec2(0.34, 0.42));
  m = min(m, sdSegment(q, vec2(-0.32, 0.17), vec2(0.34, 0.17)));
  vec2 k = q - vec2(-0.10, 0.17);
  m = min(m, k.x > 0.0 ? abs(length(k) - 0.25) : length(vec2(k.x, abs(k.y) - 0.25)));
  m = min(m, sdSegment(q, vec2(-0.32, -0.08), vec2(-0.10, -0.08)));
  m = min(m, sdSegment(q, vec2(-0.28, -0.08), vec2(0.20, -0.52)));
  float mark = extrude(m - 0.052, p.z, 0.105, 0.03);
  return smin(disc, mark, 0.025);
}`,

  /** CoalTrack AI. A safety helmet with a headlamp. */
  helmet: /* glsl */ `
float map(vec3 p) {
  p.xz = rot2(0.62) * p.xz;
  p.y += 0.26;
  float dome = sdEllipsoid(p, vec3(0.70, 0.74, 0.86));
  dome = smax(dome, -p.y - 0.02, 0.05);
  float hollow = sdEllipsoid(p + vec3(0.0, 0.10, 0.0), vec3(0.60, 0.64, 0.76));
  dome = smax(dome, -hollow, 0.04);
  vec3 b = p - vec3(0.0, 0.0, 0.10);
  float brim = extrude(length(b.xz / vec2(0.83, 1.06)) * 0.9 - 0.9, b.y + 0.015 - 0.05 * b.z * b.z, 0.045, 0.035) * 0.85;
  brim = smax(brim, -sdEllipsoid(p, vec3(0.62, 0.5, 0.78)), 0.04);
  float d = smin(dome, brim, 0.07);
  float ridge = sdBox(vec3(p.x, length(p.yz / vec2(0.74, 0.86)) * 0.8 - 0.8, 0.0), vec3(0.085, 0.045, 1.0), 0.03);
  ridge = smax(ridge, -p.y + 0.10, 0.05);
  d = smin(d, ridge, 0.05);
  vec3 l = p - vec3(0.0, 0.34, 0.86);
  float lamp = sdCyl(l.xzy, 0.215, 0.135, 0.04);
  lamp = smax(lamp, -sdCyl(l.xzy - vec3(0.0, 0.155, 0.0), 0.155, 0.075, 0.02), 0.03);
  return smin(d, lamp, 0.05);
}`,

  /** Digital Xerox. A sheet caught mid-flight with one corner turned. */
  sheet: /* glsl */ `
float map(vec3 p) {
  p.xy = rot2(0.10) * p.xy;
  float wave = 0.15 * sin(p.y * 2.3 + 0.6) + 0.07 * sin(p.x * 3.1 - 0.5);
  float corner = max(p.x * 0.72 + p.y * 0.72 - 0.70, 0.0);
  float z = p.z - wave - corner * corner * 2.1;
  float page = extrude(sdRect(p.xy, vec2(0.66, 0.92), 0.05), z, 0.042, 0.034) * 0.72;
  float l1 = extrude(sdRect(p.xy - vec2(-0.12, 0.44), vec2(0.34, 0.042), 0.04), z - 0.042, 0.03, 0.02) * 0.72;
  float l2 = extrude(sdRect(p.xy - vec2(0.0, 0.16), vec2(0.46, 0.042), 0.04), z - 0.042, 0.03, 0.02) * 0.72;
  float l3 = extrude(sdRect(p.xy - vec2(0.0, -0.10), vec2(0.46, 0.042), 0.04), z - 0.042, 0.03, 0.02) * 0.72;
  float l4 = extrude(sdRect(p.xy - vec2(-0.17, -0.36), vec2(0.29, 0.042), 0.04), z - 0.042, 0.03, 0.02) * 0.72;
  return smin(page, min(min(l1, l2), min(l3, l4)), 0.02);
}`,

  /** About. The identity card the monogram settles into. */
  card: /* glsl */ `
float map(vec3 p) {
  return extrude(sdRect(p.xy, vec2(1.02, 0.643), 0.09), p.z, 0.045, 0.03);
}`,

  /** Ledgerly. The coin seen edge-on, stretched into the bar of a scanner. */
  bar: /* glsl */ `
float map(vec3 p) {
  return sdCapsule(p * vec3(1.0, 1.0, 0.8), vec3(-1.06, 0.0, 0.0), vec3(1.06, 0.0, 0.0), 0.062);
}`,

  /** Digital Xerox. The flying sheet, settled flat before it becomes paper. */
  page: /* glsl */ `
float map(vec3 p) {
  return extrude(sdRect(p.xy, vec2(0.74, 1.04), 0.035), p.z, 0.042, 0.03);
}`,

  /** Education. A closed hardcover with a rounded spine on the left and a block of pages. */
  tome: /* glsl */ `
float map(vec3 p) {
  float bow = 0.07 * (1.0 - sat(p.z * p.z / 0.05));
  float cover = sdBox(p + vec3(bow * step(p.x, -0.5) * 0.6, 0.0, 0.0), vec3(0.76, 1.04, 0.20), 0.05);
  float pages = sdBox(p - vec3(0.10, 0.0, 0.0), vec3(0.76, 0.985, 0.135), 0.03);
  float inside = sdBox(p - vec3(0.24, 0.0, 0.0), vec3(0.86, 1.30, 0.142), 0.02);
  return min(smax(cover, -inside, 0.025), pages);
}`,

  /** Contact, resolved. */
  globe: /* glsl */ `
float map(vec3 p) { return length(p) - 0.86; }`,

  /** Not found. */
  lost: /* glsl */ `
float four(vec2 q) {
  float d = sdSegment(q, vec2(0.10, 0.50), vec2(-0.24, -0.14));
  d = min(d, sdSegment(q, vec2(-0.24, -0.14), vec2(0.26, -0.14)));
  return min(d, sdSegment(q, vec2(0.12, 0.10), vec2(0.12, -0.50)));
}
float map(vec3 p) {
  float a = four(p.xy - vec2(-0.76, 0.0));
  float b = four(p.xy - vec2(0.76, 0.0));
  vec2 z = p.xy;
  float o = abs(sdRect(z, vec2(0.27, 0.50), 0.27));
  float d = min(min(a, b), o);
  float drip = sdCapsule(p, vec3(0.88, -0.50, 0.0), vec3(0.88, -0.78, 0.0), 0.045);
  drip = smin(drip, length(p - vec3(0.88, -0.86, 0.0)) - 0.075, 0.07);
  return smin(tube(d, p.z, 0.098, 0.8), drip, 0.08);
}`,

  /** A resting droplet. Start of the intro and the neutral form of the playground. */
  drop: /* glsl */ `
float map(vec3 p) { return sdEllipsoid(p, vec3(0.60, 0.56, 0.60)); }`,
} as const;

export type ShapeId = keyof typeof SHAPES;
export const SHAPE_IDS = Object.keys(SHAPES) as ShapeId[];
