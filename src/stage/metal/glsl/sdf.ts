/**
 * Shared signed-distance helpers. Used by the volume baker (every silhouette) and by scene shaders.
 * All shapes live in a cube of half-extent VOLUME_EXTENT, and keep a margin so that liquid bulges
 * never touch the volume boundary.
 */
export const VOLUME_EXTENT = 1.25;

export const SDF_HELPERS = /* glsl */ `
float sat(float x) { return clamp(x, 0.0, 1.0); }

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

/* Cubic polynomial smooth minimum. Curvature continuous, which keeps chrome reflections clean. */
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * h * k * (1.0 / 6.0);
}
float smax(float a, float b, float k) { return -smin(-a, -b, k); }

float sdBox(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

float sdRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * sat(dot(pa, ba) / dot(ba, ba)));
}

float sdCapsule(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  return length(pa - ba * sat(dot(pa, ba) / dot(ba, ba))) - r;
}

float sdEllipsoid(vec3 p, vec3 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-4);
}

float sdTorus(vec3 p, float R, float r) {
  return length(vec2(length(p.xy) - R, p.z)) - r;
}

/* Cylinder along y with rounded edges. */
float sdCyl(vec3 p, float radius, float halfHeight, float round_) {
  vec2 d = vec2(length(p.xz) - radius + round_, abs(p.y) - halfHeight + round_);
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - round_;
}

/* Right-facing half circle centreline, open on the left. */
float sdHalfArc(vec2 p, vec2 c, float r) {
  p -= c;
  return p.x > 0.0 ? abs(length(p) - r) : length(vec2(p.x, abs(p.y) - r));
}

float sdTriangle(vec2 p, vec2 p0, vec2 p1, vec2 p2) {
  vec2 e0 = p1 - p0, e1 = p2 - p1, e2 = p0 - p2;
  vec2 v0 = p - p0, v1 = p - p1, v2 = p - p2;
  vec2 pq0 = v0 - e0 * sat(dot(v0, e0) / dot(e0, e0));
  vec2 pq1 = v1 - e1 * sat(dot(v1, e1) / dot(e1, e1));
  vec2 pq2 = v2 - e2 * sat(dot(v2, e2) / dot(e2, e2));
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(pq0, pq0), s * (v0.x * e0.y - v0.y * e0.x)),
                   vec2(dot(pq1, pq1), s * (v1.x * e1.y - v1.y * e1.x))),
                   vec2(dot(pq2, pq2), s * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y);
}

/* Turn a 2D distance into a solid with half depth h and a rounded edge. */
float extrude(float d2, float z, float h, float r) {
  vec2 w = vec2(d2 + r, abs(z) - h + r);
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - r;
}

/* Turn a centreline distance into an elliptical tube. */
float tube(float dc, float z, float r, float flatten_) {
  return length(vec2(dc, z * flatten_)) - r;
}
`;
