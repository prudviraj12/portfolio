'use client';

import { useEffect, useMemo, useRef } from 'react';
import { SphereGeometry, ShaderMaterial, type Group } from 'three';
import { placeOf, useAnchoredGroup, useCompiled, useStageFrame } from '@/stage/hooks';
import { stageState } from '@/stage/store';
import { Room } from './Room';

const VERTEX = /* glsl */ `
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vLocal = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
/** Twelve black and twenty white panels: a truncated icosahedron, found by asking which face is closest. */
const FRAGMENT = /* glsl */ `
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormalW;
const float PHI = 1.618034;
float first, second, dark;
void face(float d, float isDark) {
  if (d > first) { second = first; first = d; dark = isDark; }
  else if (d > second) second = d;
}
void main() {
  vec3 a = abs(normalize(vLocal));
  const float p = 1.0 / (1.902113 * 2.3274), h = 1.0 / (1.7320508 * 2.2673);
  first = -1.0; second = -1.0; dark = 0.0;
  face((PHI * a.z + a.y) * p, 1.0); face((PHI * a.z - a.y) * p, 1.0);
  face((PHI * a.x + a.z) * p, 1.0); face((PHI * a.x - a.z) * p, 1.0);
  face((PHI * a.y + a.x) * p, 1.0); face((PHI * a.y - a.x) * p, 1.0);
  face((PHI * a.z + a.x / PHI) * h, 0.0); face((PHI * a.z - a.x / PHI) * h, 0.0);
  face((PHI * a.x + a.y / PHI) * h, 0.0); face((PHI * a.x - a.y / PHI) * h, 0.0);
  face((PHI * a.y + a.z / PHI) * h, 0.0); face((PHI * a.y - a.z / PHI) * h, 0.0);
  face((a.x + a.y + a.z) * h, 0.0);
  face((-a.x + a.y + a.z) * h, 0.0); face((a.x - a.y + a.z) * h, 0.0); face((a.x + a.y - a.z) * h, 0.0);
  float gap = (first - second) * 2.4;
  float w = fwidth(gap);
  float seam = 1.0 - smoothstep(0.010, 0.010 + max(w, 0.004), gap);
  float cushion = smoothstep(0.0, 0.11, gap);
  vec3 skin = mix(vec3(0.86, 0.86, 0.88), vec3(0.018, 0.018, 0.021), dark);
  vec3 n = normalize(vNormalW), v = normalize(cameraPosition - vWorld);
  /* The same studio as everywhere: key from the upper left, a rim from behind on the right. */
  float key = clamp(dot(n, normalize(vec3(-0.55, 0.68, 0.50))), 0.0, 1.0);
  float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0) * clamp(n.x * 0.8 + 0.4, 0.0, 1.0);
  float gloss = pow(clamp(dot(reflect(-v, n), normalize(vec3(-0.45, 0.72, 0.52))), 0.0, 1.0), 30.0);
  vec3 color = skin * (0.045 + key * 1.05) * (0.72 + 0.28 * cushion);
  color += vec3(0.70, 0.76, 0.86) * rim * 0.42 + gloss * mix(0.16, 0.34, dark);
  color *= 1.0 - seam * 0.82;
  /* It stands on something. */
  color *= 0.45 + 0.55 * smoothstep(-1.0, -0.35, n.y);
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;

/** The football of the last chapter. The page moves it, and it turns exactly as far as it rolls. */
export default function AboutScene() {
  const group = useRef<Group>(null);
  const ball = useMemo(
    () => ({
      geometry: new SphereGeometry(1, 64, 48),
      material: new ShaderMaterial({
        name: 'football',
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        toneMapped: false,
      }),
    }),
    [],
  );
  const ready = useCompiled(group);
  useAnchoredGroup('football', group);
  useEffect(
    () => () => {
      ball.geometry.dispose();
      ball.material.dispose();
      placeOf('football')?.removeAttribute('data-drawn');
    },
    [ball],
  );
  useStageFrame(() => {
    const marker = placeOf('football');
    const node = group.current;
    if (!node) return;
    node.visible = ready.current && Boolean(marker) && stageState().phase !== 'departing';
    if (!marker || !node.visible) return;
    if (!marker.dataset.drawn) marker.dataset.drawn = 'true';
    const box = marker.getBoundingClientRect();
    const start = marker.closest('section')?.getBoundingClientRect().left ?? 0;
    node.rotation.set(0.35, 0.5, -0.2 - (box.left - start) / Math.max(box.width / 2, 1), 'ZXY');
  });
  return (
    <>
      <Room />
      <group ref={group} visible={false}>
        <mesh geometry={ball.geometry} material={ball.material} />
      </group>
    </>
  );
}
