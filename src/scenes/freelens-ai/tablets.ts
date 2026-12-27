import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  type Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import { createPlateGeometry } from '@/stage/geometry/plate';
import type { Air } from './fibres';

const VERTEX = /* glsl */ `
attribute vec2 aGlow;   /* x light inside, y there at all */
uniform vec3 uHeart;
varying vec3 vNormalW;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec2 vGlow;
varying vec3 vHeart;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vLocal = position;
  vNormalW = normalize(mat3(instanceMatrix) * normal);
  vGlow = aGlow;
  vHeart = uHeart;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
/* Dark glass with a light in it. The edges carry the light, as they do in a real pane. */
const FRAGMENT = /* glsl */ `
uniform vec3 uDeep;
uniform vec3 uBright;
uniform float uAmount;
varying vec3 vNormalW;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec2 vGlow;
varying vec3 vHeart;
void main() {
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 n = normalize(vNormalW);
  vec3 r = reflect(-v, n);
  float side = 1.0 - smoothstep(0.55, 0.95, abs(n.z));
  float rim = pow(1.0 - abs(dot(n, v)), 2.0);
  float box = smoothstep(0.62, 0.92, dot(r, normalize(vec3(-0.45, 0.80, 0.42))));
  float heart = pow(max(dot(r, normalize(vHeart - vWorld)), 0.0), 6.0);
  /* Three lines of something written on each. */
  float row = vLocal.y * 9.0;
  float words = smoothstep(0.24, 0.16, abs(fract(row) - 0.5)) * step(abs(row), 2.5) * step(vLocal.x, 0.42 - 0.5 * fract(floor(row) * 0.37)) * step(-0.58, vLocal.x);
  vec3 c = vec3(0.030, 0.022, 0.062) + vec3(0.80, 0.78, 0.88) * box * 0.35 + uBright * heart * 0.9;
  c += (uDeep * 0.55 + uBright * 0.35) * (rim + side * 0.45);
  c = mix(c, uBright * (0.42 + words * 1.4) + uDeep * 0.25, clamp(vGlow.x, 0.0, 1.0) * 0.86);
  c += vec3(0.95, 0.92, 1.0) * max(vGlow.x - 1.0, 0.0);
  gl_FragColor = vec4(c, vGlow.y * uAmount);
  #include <colorspace_fragment>
}
`;

const matrix = new Matrix4();
const size = new Vector3();

/** Something worth remembering, as a small pane of glass. The same object everywhere on the page. */
export function createTablets(air: Air, most: number) {
  const geometry = createPlateGeometry(0.72, 0.5, 0.13, 0.14, 0.045, 4);
  const glow = new InstancedBufferAttribute(new Float32Array(most * 2), 2).setUsage(DynamicDrawUsage);
  geometry.setAttribute('aGlow', glow);
  const material = new ShaderMaterial({
    name: 'tablets',
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uHeart: air.uHeart, uDeep: air.uDeep, uBright: air.uBright, uAmount: air.uAmount },
    transparent: true,
    toneMapped: false,
  });
  const mesh = new InstancedMesh(geometry, material, most);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  mesh.count = 0;
  let used = 0;
  return {
    mesh,
    begin(): void {
      used = 0;
    },
    add(at: Vector3, turn: Quaternion, scale: number, light: number, there = 1): void {
      if (used >= most || there < 0.01 || scale < 1e-4) return;
      mesh.setMatrixAt(used, matrix.compose(at, turn, size.setScalar(scale)));
      glow.setXY(used, light, there);
      used++;
    },
    end(): void {
      mesh.count = used;
      mesh.visible = used > 0;
      if (!used) return;
      for (const attribute of [mesh.instanceMatrix, glow]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, used * attribute.itemSize);
        attribute.needsUpdate = true;
      }
    },
    dispose(): void {
      mesh.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
export type Tablets = ReturnType<typeof createTablets>;
