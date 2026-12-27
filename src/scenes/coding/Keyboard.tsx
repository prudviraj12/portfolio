'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  CanvasTexture,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  type IUniform,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { keyAt, keyboard, KEYBOARD_DEPTH, KEYBOARD_WIDTH, KEYS } from '@/features/coding/keys';
import { clamp, damp, lerp, smoothstep } from '@/lib/math';
import { getProgress, placeOf, readRect, stageLoop, useCompiled, useStageFrame } from '@/stage/hooks';
import { linear } from '@/stage/metal/studioUniforms';
import { stageState } from '@/stage/store';

const CAP = 0.44;
/** How far a key goes down. */
const TRAVEL = 0.2;
const ATLAS = 8;

/**
 * Everything is lit in the measure of the keyboard: the screen stands behind it and is cool, the lamp to the right of
 * it is warm. The keys carry their own light below and in their letters.
 */
const LIGHT = /* glsl */ `
uniform float uShown;
uniform float uTime;
uniform vec2 uWave;     /* how far a ring of light has come, and how strong it is */
uniform vec3 uCyan;
uniform vec3 uGold;
const vec3 EYE = vec3(0.0, 0.78, 0.62);
vec3 lamps(vec3 n, vec3 at, float rough) {
  vec3 warm = normalize(vec3(10.5, 5.2, -1.4) - at);
  vec3 cool = normalize(vec3(0.4, 3.4, -7.6) - at);
  float near = 1.0 / (1.0 + dot(at.xz - vec2(9.0, -0.6), at.xz - vec2(9.0, -0.6)) * 0.016);
  vec3 light = vec3(1.0, 0.60, 0.27) * max(dot(n, warm), 0.0) * near * 2.3;
  light += vec3(0.20, 0.72, 0.82) * max(dot(n, cool), 0.0) * 0.62;
  light += vec3(0.05, 0.07, 0.08) * (0.6 + 0.4 * n.y);
  float a = pow(max(dot(n, normalize(warm + EYE)), 0.0), rough);
  float b = pow(max(dot(n, normalize(cool + EYE)), 0.0), rough);
  return light * 0.075 + vec3(1.0, 0.72, 0.42) * a * near * 0.34 + vec3(0.30, 0.82, 0.92) * b * 0.26;
}
float ring(vec2 at) { float d = length(at) - uWave.x; return exp(-d * d * 0.55) * uWave.y; }
`;

const KEY_VERTEX = /* glsl */ `
attribute vec4 aKey;     /* x, z, width, number */
attribute vec2 aPress;   /* how far it is down, and how warm it still is */
varying vec3 vAt;
varying vec3 vN;
varying vec2 vTop;
varying float vUp;
varying float vId;
varying vec2 vPress;
varying vec2 vMiddle;
void main() {
  vec3 p = position;
  float up = p.y / ${CAP.toFixed(2)} + 0.5;
  p.x -= sign(p.x) * 0.075 * up;
  p.z -= sign(p.z) * 0.065 * up;
  vTop = vec2(p.x + sign(position.x) * (aKey.z - 1.0) * 0.5, p.z);
  p.x = vTop.x + aKey.x;
  p.z += aKey.y;
  p.y += ${(CAP / 2).toFixed(2)} + 0.09 - aPress.x * ${TRAVEL.toFixed(2)};
  vAt = p;
  vN = normal;
  vUp = up;
  vId = aKey.w;
  vPress = aPress;
  vMiddle = aKey.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;
const KEY_FRAGMENT = /* glsl */ `
${LIGHT}
uniform sampler2D uPrints;
uniform float uHovered;
varying vec3 vAt;
varying vec3 vN;
varying vec2 vTop;
varying float vUp;
varying float vId;
varying vec2 vPress;
varying vec2 vMiddle;
void main() {
  vec3 n = normalize(vN);
  float top = smoothstep(0.72, 0.94, n.y);
  /* The caps are a little hollow, so their tops catch the light differently from side to side. */
  n = normalize(n + vec3(-vTop.x * 0.20, 0.0, -vTop.y * 0.22) * top);
  float hover = 1.0 - step(0.5, abs(vId - uHovered));
  float wave = ring(vMiddle);
  vec3 glow = mix(uCyan, uGold, clamp(wave * 1.4, 0.0, 1.0));
  vec3 color = lamps(n, vAt, 26.0) * mix(0.72, 1.0, top);
  color += glow * (0.014 + 0.10 * vPress.y + 0.035 * hover + 0.22 * wave) * top;
  /* Light from below gets out between the keys. */
  color += glow * exp(-vUp * 6.5) * (0.30 + 1.5 * vPress.y + 1.8 * wave) * (1.0 - top);
  if (top > 0.01) {
    vec2 q = vTop / 0.80 + 0.5;
    float inside = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
    /* Between the corners of a triangle a whole number is not quite whole any more. */
    float id = floor(vId + 0.5);
    vec2 cell = vec2(mod(id, ${ATLAS.toFixed(1)}), floor((id + 0.5) / ${ATLAS.toFixed(1)}));
    float print = texture2D(uPrints, vec2((cell.x + clamp(q.x, 0.02, 0.98)) / ${ATLAS.toFixed(1)}, 1.0 - (cell.y + clamp(q.y, 0.02, 0.98)) / ${ATLAS.toFixed(1)})).a;
    color += mix(glow, vec3(0.86, 0.98, 1.0), 0.35) * print * inside * top * (0.62 + 0.9 * vPress.y + 0.3 * hover + 1.3 * wave);
  }
  gl_FragColor = vec4(color * uShown, uShown);
  #include <colorspace_fragment>
}
`;

const BASE_VERTEX = /* glsl */ `
varying vec3 vAt;
varying vec3 vN;
void main() {
  vAt = position + vec3(0.0, -0.14, 0.0);
  vN = normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.0);
}
`;
const BASE_FRAGMENT = /* glsl */ `
${LIGHT}
varying vec3 vAt;
varying vec3 vN;
void main() {
  vec3 n = normalize(vN);
  float top = smoothstep(0.8, 0.98, n.y);
  vec2 edge = abs(vAt.xz) - vec2(${(KEYBOARD_WIDTH / 2).toFixed(1)}, ${(KEYBOARD_DEPTH / 2).toFixed(1)});
  float well = smoothstep(0.03, -0.03, max(edge.x, edge.y)) * top;
  vec3 color = lamps(n, vAt, 44.0) * 1.5 + vec3(0.010, 0.013, 0.015);
  /* Under the keys the plate is black and full of light. */
  float wave = ring(vAt.xz);
  vec3 glow = mix(uCyan, uGold, clamp(wave * 1.4, 0.0, 1.0));
  color = mix(color, glow * (0.16 + 0.05 * sin(vAt.x * 0.5 + uTime * 0.6) + 0.9 * wave), well);
  gl_FragColor = vec4(color * uShown, uShown);
  #include <colorspace_fragment>
}
`;

const SHADE_FRAGMENT = /* glsl */ `
${LIGHT}
varying vec2 vAt;
void main() {
  vec2 q = abs(vAt - vec2(-0.55, 0.12)) - vec2(${(KEYBOARD_WIDTH / 2).toFixed(1)}, ${(KEYBOARD_DEPTH / 2).toFixed(1)}) + 0.1;
  float off = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  float shade = 0.86 * exp(-max(off, 0.0) * 1.15);
  vec3 spill = mix(uCyan, uGold, clamp(uWave.y, 0.0, 1.0)) * exp(-max(off, 0.0) * 0.75) * (0.030 + 0.10 * uWave.y);
  /* Premultiplied: it takes light from the desk and gives a little of its own. */
  gl_FragColor = vec4(spill * uShown, shade * uShown);
}
`;

/** One small picture with all prints, eight by eight. */
function drawPrints(): CanvasTexture {
  const side = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side * ATLAS;
  const g = canvas.getContext('2d')!;
  const family = getComputedStyle(document.body).fontFamily;
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  KEYS.forEach(({ print }, i) => {
    const word = print.length > 1;
    g.font = `${word ? 500 : 560} ${word ? 36 : 58}px ${family}`;
    g.fillText(
      word ? print : print.toUpperCase(),
      ((i % ATLAS) + 0.5) * side,
      (Math.floor(i / ATLAS) + 0.52) * side,
    );
  });
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

function build() {
  const shared = {
    uShown: { value: 0 },
    uTime: { value: 0 },
    uWave: { value: [0, 0] },
    uCyan: { value: linear('#37d7ee') },
    uGold: { value: linear('#ffc266') },
  } satisfies Record<string, IUniform>;

  const cap = new RoundedBoxGeometry(0.92, CAP, 0.92, 3, 0.11);
  const geometry = new InstancedBufferGeometry();
  geometry.index = cap.index;
  geometry.setAttribute('position', cap.getAttribute('position'));
  geometry.setAttribute('normal', cap.getAttribute('normal'));
  geometry.setAttribute(
    'aKey',
    new InstancedBufferAttribute(new Float32Array(KEYS.flatMap(({ x, z, width }, i) => [x, z, width, i])), 4),
  );
  const press = new InstancedBufferAttribute(new Float32Array(KEYS.length * 2), 2);
  press.setUsage(DynamicDrawUsage);
  geometry.setAttribute('aPress', press);
  geometry.instanceCount = KEYS.length;

  const prints = drawPrints();
  const own = { ...shared, uPrints: { value: prints }, uHovered: { value: -1 } };
  const look = { transparent: true, toneMapped: false } as const;
  const keys = new Mesh(
    geometry,
    new ShaderMaterial({
      ...look,
      name: 'keys',
      vertexShader: KEY_VERTEX,
      fragmentShader: KEY_FRAGMENT,
      uniforms: own,
    }),
  );
  const base = new Mesh(
    new RoundedBoxGeometry(KEYBOARD_WIDTH + 0.7, 0.46, KEYBOARD_DEPTH + 0.7, 4, 0.2),
    new ShaderMaterial({
      ...look,
      name: 'keyboard-base',
      vertexShader: BASE_VERTEX,
      fragmentShader: BASE_FRAGMENT,
      uniforms: shared,
    }),
  );
  const shade = new Mesh(
    new PlaneGeometry(26, 15).rotateX(-Math.PI / 2).translate(0, -0.4, 0),
    new ShaderMaterial({
      ...look,
      name: 'keyboard-shade',
      premultipliedAlpha: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: SHADE_FRAGMENT,
      uniforms: shared,
    }),
  );
  shade.renderOrder = 2;
  base.renderOrder = 3;
  keys.renderOrder = 4;
  const root = new Group();
  root.add(shade, base, keys);
  root.traverse((node) => (node.frustumCulled = false));
  root.visible = false;
  return {
    root,
    shared,
    press,
    hovered: own.uHovered,
    dispose(): void {
      cap.dispose();
      prints.dispose();
      for (const mesh of [keys, base, shade]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}

const from = new Vector3();
const to = new Vector3();

/** The keyboard in front of the screen. What is typed above goes down here, and its own keys can be pressed. */
export function Keyboard() {
  const world = useMemo(() => build(), []);
  const camera = useThree((state) => state.camera);
  const compiled = useCompiled(world.root);
  const state = useMemo(
    () => ({
      shown: 0,
      /** Seconds that a key is still held. */
      held: new Float32Array(KEYS.length),
      waves: keyboard.waves,
      wave: Infinity,
    }),
    [],
  );

  useEffect(() => {
    keyboard.pick = (x, y) => {
      const { root } = world;
      if (!root.visible) return null;
      from.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0).unproject(camera);
      to.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.9).unproject(camera);
      root.worldToLocal(from);
      root.worldToLocal(to).sub(from);
      const t = (CAP - from.y) / (to.y || 1e-9);
      return t > 0 ? keyAt(from.x + to.x * t, from.z + to.z * t) : null;
    };
    return () => {
      keyboard.pick = null;
      keyboard.live = false;
      keyboard.strokes.length = 0;
      keyboard.hovered = null;
      world.dispose();
    };
  }, [world, camera]);

  useStageFrame(({ time, dt, width, height, unitsPerPixel: unit }) => {
    const { root, shared, press, hovered } = world;
    const marker = placeOf('keyboard');
    const { motion, phase, preview } = stageState();
    const calm = motion === 'reduced';
    const progress = calm ? 1 : getProgress('coding-shell');
    const wanted = compiled.current && marker && progress > 0.05 && !preview && phase !== 'departing' ? 1 : 0;
    state.shown = calm ? wanted : damp(state.shown, wanted, phase === 'departing' ? 18 : 7, dt);
    let busy = Math.abs(state.shown - wanted) > 0.01;
    root.visible = Boolean(marker) && state.shown > 0.01;
    keyboard.live = root.visible;
    if (!root.visible || !marker) {
      keyboard.strokes.length = 0;
      if (busy) stageLoop.poke();
      return;
    }

    const rect = readRect(marker);
    /* It lies flat while it comes in and is tilted towards the reader when it has arrived. */
    const come = calm ? 1 : smoothstep(0.3, 0.92, progress);
    const tilt = lerp(0.42, 0.86, come);
    root.scale.setScalar(Math.min(rect.width / (KEYBOARD_WIDTH + 1.4), rect.height / 5.3) * unit);
    root.position.set((rect.x - width / 2) * unit, (height / 2 - rect.y - rect.height * 0.03) * unit, 0);
    root.rotation.x = tilt;

    keyboard.strokes = keyboard.strokes.filter((stroke) => {
      stroke.wait -= dt;
      if (stroke.wait > 0) return true;
      state.held[stroke.key] = 0.085;
      return false;
    });
    busy ||= keyboard.strokes.length > 0;
    const values = press.array as Float32Array;
    let moved = false;
    for (let i = 0; i < KEYS.length; i++) {
      const down = state.held[i]! > 0;
      state.held[i] = Math.max(0, state.held[i]! - dt);
      const depth = values[i * 2]!;
      const heat = values[i * 2 + 1]!;
      if (!down && depth === 0 && heat === 0) continue;
      const next = calm ? 0 : damp(depth, down ? 1 : 0, down ? 48 : 20, dt);
      const warm = down ? 1 : damp(heat, 0, 5, dt);
      values[i * 2] = next < 0.002 && !down ? 0 : next;
      values[i * 2 + 1] = warm < 0.004 ? 0 : warm;
      moved = true;
    }
    if (moved) press.needsUpdate = true;

    if (keyboard.waves !== state.waves) {
      state.waves = keyboard.waves;
      state.wave = 0;
    }
    if (state.wave < 2.2) {
      state.wave += dt;
      busy = true;
    }
    const power = calm ? 0 : clamp(state.wave * 6) * (1 - smoothstep(1.1, 2.1, state.wave));
    shared.uWave.value = [Math.min(state.wave, 3) * 7.5, Number.isFinite(state.wave) ? power : 0];
    shared.uTime.value = calm ? 0 : time % 3600;
    shared.uShown.value = state.shown;
    hovered.value = keyboard.hovered ?? -1;
    if (busy || moved) stageLoop.poke();
  });

  return <primitive object={world.root} />;
}
