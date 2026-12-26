import { Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector4 } from 'three';

export const BODIES = 6;

/** Soft bodies seen from the front: thin skin, hardly any filling, and a bridge wherever two of them come close. */
const FRAGMENT = /* glsl */ `
uniform vec2 uWindow;
uniform float uRatio;
uniform float uTime;
uniform float uShown;
uniform vec4 uBody[${BODIES}];   /* centre and half size in pixels */
uniform vec4 uState[${BODIES}];  /* x lit, y grown */
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float body(vec2 p, vec4 b, float seed, float grown) {
  vec2 r = b.zw * max(grown, 0.001);
  vec2 q = p - b.xy;
  float a = atan(q.y / r.y, q.x / r.x);
  float wave = 0.034 * sin(a * 2.0 + uTime * 0.33 + seed * 2.4) + 0.022 * sin(a * 3.0 - uTime * 0.27 + seed * 5.1) + 0.012 * sin(a * 5.0 + uTime * 0.21 + seed);
  float k = length(q / r);
  /* Distance to an ellipse, good enough close to its edge. */
  return (k - 1.0 - wave) * k / max(length(q / (r * r)), 1e-5);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uWindow.y * uRatio - gl_FragCoord.y) / uRatio;
  float k = 15.0, sum = 0.0, lit = 0.0, whole = 0.0;
  for (int i = int(min(uTime, 0.0)); i < ${BODIES}; i++) {
    float d = body(p, uBody[i], float(i), uState[i].y);
    float w = exp(-d / k);
    sum += w;
    lit += w * uState[i].x;
    whole += w * uState[i].y;
  }
  float d = -k * log(max(sum, 1e-9));
  lit /= max(sum, 1e-9);
  whole /= max(sum, 1e-9);
  vec2 g = vec2(dFdx(d), -dFdy(d)) * uRatio;
  vec2 n = g / max(length(g), 0.2);
  float inside = smoothstep(0.8, -0.8, d);
  float depth = max(-d, 0.0);
  /* The skin is thickest where it is seen from the side. */
  float rim = exp(-depth / 9.0), wide = exp(-depth / 34.0);
  float key = max(dot(n, normalize(vec2(-0.55, -0.83))), 0.0), back = max(dot(n, normalize(vec2(0.7, 0.7))), 0.0);
  vec3 violet = vec3(0.23, 0.095, 0.78), pale = vec3(0.74, 0.62, 1.0);
  vec3 c = violet * (0.030 + 0.045 * lit) + violet * wide * (0.12 + 0.20 * lit);
  c += pale * rim * (0.07 + 0.50 * pow(key, 2.0) + 0.26 * pow(back, 3.0)) * (0.45 + 0.75 * lit);
  /* One long window reflected in the upper left of every body. */
  c += pale * smoothstep(6.0, 0.0, abs(depth - 13.0)) * smoothstep(0.80, 0.99, key) * (0.14 + 0.24 * lit);
  float outer = exp(-max(d, 0.0) / 26.0) * (1.0 - inside);
  c = c * inside + violet * outer * 0.07 * (0.2 + lit);
  c *= uShown * smoothstep(0.0, 0.5, whole);
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}
`;

export function createMembranes() {
  const mesh = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      name: 'membranes',
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.999, 1.0); }',
      fragmentShader: FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: 2,
      toneMapped: false,
      uniforms: {
        uWindow: { value: new Vector2(1, 1) },
        uRatio: { value: 1 },
        uTime: { value: 0 },
        uShown: { value: 0 },
        uBody: { value: Array.from({ length: BODIES }, () => new Vector4()) },
        uState: { value: Array.from({ length: BODIES }, () => new Vector4()) },
      },
    }),
  );
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  return mesh;
}
