'use client';

import { useEffect, useMemo, useRef } from 'react';
import {
  DoubleSide,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  BoxGeometry,
  type BufferGeometry,
} from 'three';
import { damp } from '@/lib/math';
import { createPlateGeometry } from '@/stage/geometry/plate';
import { placeOf, pointer, stage, stageLoop, useCompiled, useStageFrame } from '@/stage/hooks';
import { stageState } from '@/stage/store';
import { useTakeover } from '@/stage/takeover';

const LIGHT = /* glsl */ `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
/* The studio's key light from the upper left, and a little emerald from the right. */
vec3 studioLight(vec3 n) {
  float key = max(dot(n, normalize(vec3(-0.52, 0.72, 0.46))), 0.0);
  float fill = max(dot(n, normalize(vec3(0.85, 0.15, 0.5))), 0.0);
  return vec3(0.115) + vec3(1.0, 0.97, 0.91) * key * 0.95 + vec3(0.18, 0.62, 0.42) * fill * 0.17;
}
`;

/** A sheet bent around the spine. Its normal comes from the bend, so light runs over the paper as it turns. */
const LEAF_VERTEX = /* glsl */ `
uniform float uAngle;
varying vec3 vNormalW;
varying vec2 vPaper;
varying float vSpine;
vec3 sheet(vec2 q) {
  float t = q.x, bend = sin(uAngle);
  float angle = uAngle + bend * (0.38 - 0.69 * t + 0.16 * q.y);
  float y = 0.43 * sqrt(t + 0.004) * (1.0 - 0.72 * t);
  return vec3(0.94 * t * cos(angle), y + 0.92 * t * sin(angle) - 0.112, 0.66 - 1.32 * q.y);
}
void main() {
  vec3 p = sheet(uv);
  float e = 0.012;
  vec3 a = sheet(vec2(min(uv.x + e, 1.0), uv.y)) - sheet(vec2(max(uv.x - e, 0.0), uv.y));
  vec3 b = sheet(vec2(uv.x, min(uv.y + e, 1.0))) - sheet(vec2(uv.x, max(uv.y - e, 0.0)));
  vNormalW = normalize(mat3(modelMatrix) * cross(a, b));
  vPaper = uv;
  vSpine = uv.x;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;
const LEAF_FRAGMENT = /* glsl */ `
varying vec3 vNormalW;
varying vec2 vPaper;
varying float vSpine;
uniform float uBlank;
${LIGHT}
void main() {
  vec2 uv = vPaper;
  vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
  if (n.y < 0.0) n = -n;
  /* Lines of text with uneven ends, and a heading above them. */
  float rows = 24.0, row = floor(uv.y * rows);
  float body = step(0.13, uv.x) * step(uv.x, 0.60 + 0.26 * hash(vec2(row, 4.0))) * step(0.16, uv.y) * step(uv.y, 0.76);
  float words = step(0.20, hash(vec2(floor(uv.x * 46.0), row)));
  float ink = body * words * smoothstep(0.30, 0.36, fract(uv.y * rows)) * smoothstep(0.66, 0.60, fract(uv.y * rows));
  ink = max(ink, step(0.13, uv.x) * step(uv.x, 0.46) * step(0.815, uv.y) * step(uv.y, 0.85));
  float fibre = hash(floor(uv * 620.0)) * 0.5 + hash(floor(uv * 210.0)) * 0.5;
  vec3 paper = vec3(0.93, 0.865, 0.735) * (0.965 + 0.05 * fibre);
  paper = mix(paper, vec3(0.055, 0.085, 0.066), ink * 0.72 * (1.0 - uBlank));
  /* It is dark where the pages meet. */
  float fold = 1.0 - 0.72 * exp(-vSpine * 9.0);
  vec3 color = paper * studioLight(n) * fold;
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;

const SOLID_VERTEX = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vLocal;
varying vec3 vNormalL;
void main() {
  vLocal = position;
  vNormalL = normal;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
/** Bookbinder's cloth: a fine weave that breaks up the light, darker in the hinge. */
const CLOTH = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vLocal;
varying vec3 vNormalL;
${LIGHT}
void main() {
  vec2 q = abs(vNormalL.z) > 0.6 ? vLocal.xy : abs(vNormalL.y) > 0.6 ? vLocal.xz : vLocal.yz;
  vec2 weave = q * 170.0;
  float cloth = 0.5 + 0.25 * (sin(weave.x * 6.2832) + sin(weave.y * 6.2832));
  float knots = hash(floor(weave));
  vec3 n = normalize(vNormalW + (vec3(knots, hash(floor(weave) + 7.0), 0.5) - 0.5) * 0.10);
  vec3 color = vec3(0.012, 0.150, 0.092) * (0.78 + 0.30 * cloth + 0.16 * knots) * studioLight(n);
  color += vec3(0.20, 0.70, 0.46) * pow(1.0 - abs(n.z), 4.0) * 0.05;
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;
/** The block of pages seen from its cut sides: hundreds of thin edges. */
const BLOCK = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vLocal;
varying vec3 vNormalL;
${LIGHT}
void main() {
  float line = floor((vLocal.y + 1.0) * 190.0);
  float along = abs(vNormalL.x) > 0.5 ? vLocal.z : vLocal.x;
  float edge = 0.70 + 0.30 * hash(vec2(line, 1.0)) - 0.12 * hash(vec2(line, floor(along * 14.0)));
  vec3 color = vec3(0.80, 0.715, 0.56) * edge * studioLight(normalize(vNormalW));
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;

function build() {
  const root = new Group();
  const book = new Group();
  /* Tilted towards the visitor, like a book on a stand. */
  book.rotation.x = 0.86;
  root.add(book);
  const geometries: BufferGeometry[] = [];
  const materials: ShaderMaterial[] = [];
  const solid = (fragmentShader: string): ShaderMaterial => {
    const material = new ShaderMaterial({
      name: 'book',
      vertexShader: SOLID_VERTEX,
      fragmentShader,
      toneMapped: false,
    });
    materials.push(material);
    return material;
  };
  const cloth = solid(CLOTH);
  const block = solid(BLOCK);
  const board = createPlateGeometry(0.515, 0.735, 0.03, 0.062, 0.016, 8).rotateX(-Math.PI / 2);
  const pages = new BoxGeometry(0.935, 0.17, 1.325);
  geometries.push(board, pages);
  for (const side of [-1, 1]) {
    const cover = new Mesh(board, cloth);
    cover.position.set(side * 0.508, -0.215, 0);
    cover.rotation.z = side * 0.06;
    const paper = new Mesh(pages, block);
    paper.position.set(side * 0.472, -0.099, 0);
    paper.rotation.z = side * 0.085;
    book.add(cover, paper);
  }
  const sheet = new PlaneGeometry(1, 1, 46, 8);
  geometries.push(sheet);
  const leaf = (angle: number): Mesh<PlaneGeometry, ShaderMaterial> => {
    const material = new ShaderMaterial({
      name: 'leaf',
      vertexShader: LEAF_VERTEX,
      fragmentShader: LEAF_FRAGMENT,
      side: DoubleSide,
      toneMapped: false,
      uniforms: { uAngle: { value: angle }, uBlank: { value: 0 } },
    });
    materials.push(material);
    const mesh = new Mesh(sheet, material);
    mesh.frustumCulled = false;
    return mesh;
  };
  const turning = leaf(0.02);
  turning.position.y = 0.007;
  const under = leaf(0.02);
  under.position.y = 0.004;
  book.add(leaf(0), leaf(Math.PI), turning, under);
  const ribbon = new Mesh(
    createPlateGeometry(0.036, 0.25, 0.004, 0.008, 0.003, 2).rotateX(-Math.PI / 2),
    cloth,
  );
  ribbon.position.set(0.128, -0.128, 0.69);
  ribbon.rotation.z = -0.1;
  geometries.push(ribbon.geometry);
  book.add(ribbon);
  root.visible = false;
  return {
    root,
    turning,
    under,
    dispose() {
      for (const item of [...geometries, ...materials]) item.dispose();
    },
  };
}

/** The metal book turns into cloth and paper. One page follows the pointer, and a second one hesitates behind it. */
export default function EducationScene() {
  const world = useMemo(() => build(), []);
  const ready = useCompiled(world.root);
  const late = useRef(0);
  const amount = useTakeover({
    ready,
    shape: 'book',
    wanted: () => !stageState().preview && placeOf('education')?.parentElement?.dataset.book === 'open',
  });
  useEffect(() => () => world.dispose(), [world]);
  useStageFrame(({ dt }) => {
    const { root, turning, under } = world;
    const { director } = stage;
    if (!director) return;
    root.visible = amount.current > 0;
    if (!root.visible) return;
    root.position.copy(director.metal.position);
    root.rotation.copy(director.metal.rotation);
    root.scale.copy(director.metal.scale);
    const calm = stageState().motion === 'reduced';
    const target = calm ? 1.1 : amount.current * (1.42 - pointer.x * 0.85);
    const angle = turning.material.uniforms.uAngle!;
    angle.value = calm ? target : damp(angle.value as number, target, 7, dt);
    late.current = calm ? 0.42 : damp(late.current, (angle.value as number) * 0.42, 3.2, dt);
    under.material.uniforms.uAngle!.value = late.current;
    if (Math.abs((angle.value as number) - target) > 0.002) stageLoop.poke(240);
  });
  return <primitive object={world.root} />;
}
