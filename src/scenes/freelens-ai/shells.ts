import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  LatheGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { STUDIO_FUNCTION, STUDIO_UNIFORMS } from '@/stage/metal/glsl/studio';
import { studioUniforms } from '@/stage/metal/studioUniforms';

/** Outer radius of the wall in the drawing on the page, in its own units. The drawing is 660 units wide. */
export const WALL = 222;
const INNER = 194 / WALL;
/** Half of the way in, between the upper and the lower shell. */
const GATE = 21 / WALL;

/**
 * The upper back quarter of a hollow sphere, cut open towards the visitor. A slit of even width stays free below it,
 * and the same piece turned around is the lower half.
 */
function createQuarter(): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const parts: number[] = [];
  const index: number[] = [];
  const sheet = (
    columns: number,
    rows: number,
    part: number,
    at: (u: number, v: number) => [Vector3, Vector3],
  ) => {
    const base = positions.length / 3;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= columns; i++) {
        const [point, normal] = at(i / columns, j / rows);
        positions.push(...point.toArray());
        normals.push(...normal.toArray());
        parts.push(part);
      }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < columns; i++) {
        const a = base + j * (columns + 1) + i;
        index.push(a, a + 1, a + columns + 1, a + 1, a + columns + 2, a + columns + 1);
      }
  };
  /** On a sphere around the axis from gate to gate. `v` runs from the cut to the slit at the back. */
  const on = (r: number, u: number, v: number): Vector3 => {
    const least = Math.asin(GATE / r);
    const a = least + u * (Math.PI - 2 * least);
    const b = v * Math.acos(Math.min(1, GATE / (r * Math.sin(a))));
    return new Vector3(Math.cos(a), Math.sin(a) * Math.cos(b), -Math.sin(a) * Math.sin(b)).multiplyScalar(r);
  };
  for (const [r, side] of [
    [1, 1],
    [INNER, -1],
  ] as const)
    sheet(72, 28, 0, (u, v) => {
      const point = on(r, u, v);
      return [point, point.clone().multiplyScalar(side / r)];
    });
  sheet(96, 1, 1, (u, v) => [on(INNER, u, 0).lerp(on(1, u, 0), v), new Vector3(0, 0, 1)]);
  sheet(60, 1, 0, (u, v) => [on(INNER, u, 1).lerp(on(1, u, 1), v), new Vector3(0, -1, 0)]);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('aPart', new Float32BufferAttribute(parts, 1));
  geometry.setIndex(index);
  return geometry;
}

const WALL_VERTEX = /* glsl */ `
attribute float aPart;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vLocal;
varying float vPart;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vLocal = position;
  vPart = aPart;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const WALL_FRAGMENT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vLocal;
varying float vPart;
uniform vec4 uMemory;    /* light of the memories: place, strength */
uniform vec4 uQuestion;  /* light of the question on its way */
uniform float uUnit;     /* size of the drawing in the world */
uniform float uChecked;  /* membership is being looked up */
uniform float uFade;
float sat(float x) { return clamp(x, 0.0, 1.0); }
${STUDIO_UNIFORMS}
${STUDIO_FUNCTION}
/* Satin metal under one small lamp: a soft lobe and a sharper one. */
vec2 lit(vec4 lamp, vec3 n, vec3 r) {
  vec3 way = (lamp.xyz - vWorld) / uUnit;
  float near = lamp.w / (0.10 + dot(way, way) * 1.9);
  way = normalize(way);
  float shine = max(dot(r, way), 0.0);
  shine *= shine; shine *= shine;
  return vec2(max(dot(n, way), 0.0) * 0.16 + shine * 0.30, shine * shine * 0.75) * near;
}
void main() {
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 n = normalize(vNormalW);
  vec3 r = reflect(-v, n);
  float cut = step(0.5, vPart);
  float across = (length(vLocal) - ${INNER.toFixed(4)}) / ${(1 - INNER).toFixed(4)};
  float inside = (1.0 - cut) * step(dot(n, vLocal), 0.0);

  vec3 c = studio(r, mix(0.10, 0.20, cut)) * vec3(0.80, 0.77, 0.92);
  /* The hollow only sees a part of the studio. */
  c *= mix(mix(1.0, 0.30, cut), 0.13 + 0.22 * sat(1.0 + vLocal.z), inside);
  vec2 memory = lit(uMemory, n, r);
  vec2 question = lit(uQuestion, n, r);
  c += vec3(0.33, 0.13, 1.0) * memory.x + vec3(0.70, 0.55, 1.0) * memory.y;
  c += vec3(0.62, 0.50, 1.0) * question.x + vec3(1.0, 0.96, 1.0) * question.y;

  if (cut > 0.5) {
    /* The cut is hatched, as walls are in a drawing, and the hatching is what lights up. */
    float rows = fract((vLocal.x + vLocal.y) * 15.0);
    float w = fwidth((vLocal.x + vLocal.y) * 15.0);
    float groove = smoothstep(0.30 + w, 0.30 - w, abs(rows - 0.5)) * smoothstep(0.10, 0.16, across) * smoothstep(0.90, 0.84, across);
    vec3 way = (uQuestion.xyz - vWorld) / uUnit;
    float passing = uQuestion.w * exp(-dot(way, way) * 7.0);
    c += groove * (vec3(0.16, 0.07, 0.62) * (0.35 + 1.0 * uChecked) + vec3(0.62, 0.46, 1.0) * (0.42 * uChecked + passing * 1.6));
    float e = min(across, 1.0 - across);
    c += vec3(0.62, 0.52, 1.0) * smoothstep(0.09, 0.0, e) * (0.42 + 0.35 * uChecked);
  }
  gl_FragColor = vec4(c, uFade);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const GLASS_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform float uLight;
uniform float uFade;
void main() {
  float d = length(vUv);
  if (d > 1.0) discard;
  float edge = 1.0 - smoothstep(0.985, 1.0, d);
  vec3 n = vec3(vUv, sqrt(max(1.0 - d * d, 0.0)));
  float rim = pow(1.0 - n.z, 3.4);
  float box = smoothstep(0.90, 0.965, dot(n, normalize(vec3(-0.50, 0.66, 0.56)))) * 0.34;
  float low = smoothstep(0.72, 1.0, dot(n, normalize(vec3(0.55, -0.74, 0.30)))) * 0.24;
  vec3 c = mix(vec3(0.20, 0.17, 0.32), vec3(0.42, 0.26, 1.0), uLight) * (rim * 0.95 + low);
  c += vec3(0.80, 0.78, 0.90) * box;
  c += vec3(0.115, 0.045, 0.46) * (1.0 - d * 0.75) * uLight * 0.9;
  gl_FragColor = vec4(c * edge * uFade, 1.0);
  #include <colorspace_fragment>
}
`;

/** The core of the first screen, cut open: two shells with a way in and a way out, and two closed chambers inside. */
export function createCut() {
  const geometry = createQuarter();
  const wall = new ShaderMaterial({
    name: 'cut',
    vertexShader: WALL_VERTEX,
    fragmentShader: WALL_FRAGMENT,
    side: DoubleSide,
    transparent: true,
    uniforms: {
      ...studioUniforms,
      uMemory: { value: new Vector4() },
      uQuestion: { value: new Vector4() },
      uUnit: { value: 1 },
      uChecked: { value: 0 },
      uFade: { value: 0 },
    },
  });
  const upper = new Mesh(geometry, wall);
  const lower = new Mesh(geometry, wall);
  for (const mesh of [upper, lower]) {
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
  }
  const plane = new PlaneGeometry(2, 2);
  const chamber = () => {
    const mesh = new Mesh(
      plane,
      new ShaderMaterial({
        name: 'chamber',
        vertexShader:
          'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: GLASS_FRAGMENT,
        uniforms: { uLight: { value: 0 }, uFade: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
      }),
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 8;
    return mesh;
  };
  const own = chamber();
  const other = chamber();
  return {
    upper,
    lower,
    own,
    other,
    wall,
    dispose(): void {
      geometry.dispose();
      wall.dispose();
      plane.dispose();
      own.material.dispose();
      other.material.dispose();
    },
  };
}

/** A flat machined ring with softened edges, lying in the xy plane. */
export function createRing(radius: number, breadth: number, depth: number): LatheGeometry {
  const profile: Vector2[] = [];
  const corner = Math.min(breadth, depth) * 0.32;
  const corners = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ] as const;
  corners.forEach(([sx, sy], k) => {
    for (let i = 0; i <= 4; i++) {
      const angle = (k + i / 4) * (Math.PI / 2);
      profile.push(
        new Vector2(
          radius + sx * (breadth / 2 - corner) + Math.cos(angle) * corner,
          sy * (depth / 2 - corner) + Math.sin(angle) * corner,
        ),
      );
    }
  });
  profile.push(profile[0]!.clone());
  const geometry = new LatheGeometry(profile, 112);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}
