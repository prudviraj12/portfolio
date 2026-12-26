'use client';

import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  Points,
  ShaderMaterial,
  Vector3,
  Vector4,
} from 'three';
import { clamp, damp, seeded } from '@/lib/math';
import { getProgress, placeOf, readRect, stage, useCompiled, useForm, useStageFrame } from '@/stage/hooks';
import { PEEL_GLSL } from '@/stage/metal/glsl/peel';
import { SURFACE_GLSL } from '@/stage/metal/glsl/surface';
import { linear } from '@/stage/metal/studioUniforms';
import { stageState } from '@/stage/store';
import { Hall } from './Hall';

const COUNT = { high: 17000, medium: 11000, low: 6000 } as const;
/** Where the gold is written while the page passes, as a share of the window's height. */
const WRITING = 0.62;

const VERTEX = /* glsl */ `
precision highp sampler3D;
attribute vec4 aSeed;   /* xyz: where the search for a place on the trophy starts, w: random */
attribute vec4 aRest;   /* x: place along the line, yz: distance from it, w: size */
uniform sampler3D uForm;
uniform mat4 uMetal;
uniform float uLoose;   /* 0 whole trophy, 1.6 all gold is on its way */
uniform vec4 uLine;     /* x, top and bottom of the line, and where it is being written */
uniform float uUnit;    /* world units per pixel */
uniform float uTime;
uniform float uCalm;
uniform float uRatio;
varying vec3 vColor;
varying float vShown;
uniform vec3 uGold;
uniform vec3 uDeep;
${PEEL_GLSL}
${SURFACE_GLSL}

vec3 drift(vec3 p, float t) {
  return vec3(sin(p.y * 2.1 + t) + sin(p.z * 3.7 - t * 0.7), sin(p.z * 1.9 + t * 0.8) + sin(p.x * 3.1 + t), sin(p.x * 2.3 - t * 0.6) + sin(p.y * 3.3 + t * 0.9));
}

void main() {
  vec3 n;
  vec3 spot = onSurface(uForm, aSeed.xyz, n);
  float t = clamp((uLoose - peelAt(spot)) / 0.62, 0.0, 1.0);
  vec3 from = (uMetal * vec4(spot, 1.0)).xyz;
  vec3 away = normalize(mat3(uMetal) * n);
  float reach = length(uMetal[0].xyz);

  /* Resting place on the line, and the swirling head that carries whatever is not written yet. */
  float restY = mix(uLine.y, uLine.z, aRest.x);
  float written = smoothstep(-26.0, 90.0, (restY - uLine.w) / uUnit);
  float angle = aSeed.w * 6.2832 + uTime * (0.7 + aRest.w) * (1.0 - uCalm) + aRest.x * 9.0;
  float wide = 3.0 + 20.0 * aSeed.z * aSeed.z;
  vec3 head = vec3(uLine.x, uLine.w, 0.0) + vec3(cos(angle) * wide, (aSeed.x + aSeed.y - 0.9) * 54.0, sin(angle) * wide) * uUnit;
  vec3 rest = vec3(uLine.x, restY, 0.0) + vec3(aRest.y, 0.0, aRest.z) * uUnit;
  vec3 to = mix(head, rest, written);

  float e = t * t * (3.0 - 2.0 * t);
  vec3 a = from + away * reach * (0.5 + aSeed.w * 0.7) + vec3(0.0, reach * 0.35, 0.0);
  vec3 b = to + vec3((aSeed.y - 0.5) * 1.1, 1.0 + aSeed.w * 0.6, (aSeed.z - 0.5) * 1.2);
  vec3 p = mix(mix(mix(from, a, e), mix(a, b, e), e), mix(mix(a, b, e), mix(b, to, e), e), e);
  float loose = t * (1.0 - t) * 4.0;
  p += drift(p * 1.6 + aSeed.w * 2.0, uTime * 0.5) * 0.075 * loose * (1.0 - uCalm);

  vec4 view = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * view;
  float size = mix(1.15, 2.5, aRest.w * aRest.w) + 2.4 * step(0.985, aSeed.w);
  gl_PointSize = size * uRatio * (8.0 / -view.z) * step(0.0001, t);

  /* Everything still to be written travels in the head. Only its next few grains show, or it would be a solid block. */
  float ahead = (uLine.w - restY) / uUnit;
  vShown = mix(1.0, max(1.0 - smoothstep(20.0, 170.0, ahead), step(0.985, aSeed.w) * 0.8), smoothstep(0.72, 1.0, t));

  /* A flake turns as it falls and catches the light now and then. */
  float turn = aSeed.w * 40.0 + uTime * (0.6 + aRest.w * 1.4) * (1.0 - uCalm) + e * 14.0;
  float glint = pow(abs(sin(turn)), 18.0);
  float light = 0.42 + 0.58 * clamp(dot(away, normalize(vec3(-0.5, 0.75, 0.6))), 0.0, 1.0);
  vColor = mix(uDeep, uGold, aSeed.w) * mix(light, 0.62, t) + uGold * glint * 1.5;
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vShown;
void main() {
  float d = length(gl_PointCoord - 0.5);
  gl_FragColor = vec4(vColor * vShown * smoothstep(0.5, 0.26, d), 1.0);
  #include <colorspace_fragment>
}
`;

function createDust(count: number) {
  const random = seeded(2026);
  const seeds = new Float32Array(count * 4);
  const rests = new Float32Array(count * 4);
  const gauss = (): number => (random() + random() + random() + random() - 2) * 1.15;
  for (let i = 0; i < count; i++) {
    seeds.set([random(), random(), random(), random()], i * 4);
    /* Most of the gold forms the line itself. Some of it lies around it like filings. */
    const spread = random() < 0.76 ? 1.5 : 11;
    rests.set([random(), gauss() * spread, gauss() * spread, random()], i * 4);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, 4));
  geometry.setAttribute('aRest', new BufferAttribute(rests, 4));
  const material = new ShaderMaterial({
    name: 'gold-dust',
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uForm: { value: null },
      uMetal: { value: new Matrix4() },
      uLoose: { value: 0 },
      uLine: { value: new Vector4() },
      uUnit: { value: 0.004 },
      uTime: { value: 0 },
      uCalm: { value: 0 },
      uRatio: { value: 1 },
      uGold: { value: linear('#FFEFC9') },
      uDeep: { value: new Vector3(0.52, 0.29, 0.085) },
    },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 11;
  points.visible = false;
  return { points, material, geometry };
}

/** The trophy comes apart into gold, and the gold writes the line that every event hangs on. */
export default function AchievementsScene() {
  const dust = useMemo(() => createDust(COUNT[stageState().tier]), []);
  const form = useForm('trophy');
  const compiled = useCompiled(dust.points);

  useEffect(() => {
    /* Without the particles the trophy stays whole. */
    const dissolve = (): number =>
      compiled.current &&
      form.current &&
      stageState().motion === 'full' &&
      !stageState().preview &&
      placeOf('achievements-line')
        ? clamp(getProgress('achievements-opening') * 1.62)
        : 0;
    stage.dissolve = dissolve;
    return () => {
      if (stage.dissolve === dissolve) stage.dissolve = null;
      dust.geometry.dispose();
      dust.material.dispose();
    };
  }, [dust, compiled, form]);

  useStageFrame(({ time, dt, width, height, unitsPerPixel }) => {
    const { points, material } = dust;
    const marker = placeOf('achievements-line');
    const { director } = stage;
    const departing = stageState().phase === 'departing';
    const loose = getProgress('achievements-opening') * 1.62;
    points.visible =
      compiled.current &&
      Boolean(form.current && marker && director) &&
      loose > 0 &&
      !departing &&
      stageState().motion === 'full' &&
      !stageState().preview;
    if (!points.visible || !marker || !director) return;
    const u = material.uniforms;
    const rect = readRect(marker);
    const y = (px: number): number => (height / 2 - px) * unitsPerPixel;
    const top = rect.y - rect.height / 2;
    const bottom = rect.y + rect.height / 2;
    const writing = clamp(height * WRITING, top, bottom);
    u.uForm!.value = form.current;
    (u.uMetal!.value as Matrix4).copy(director.metal.matrixWorld);
    (u.uLine!.value as Vector4).set((rect.x - width / 2) * unitsPerPixel, y(top), y(bottom), y(writing));
    u.uLoose!.value = loose;
    u.uUnit!.value = unitsPerPixel;
    u.uTime!.value = time;
    u.uCalm!.value = damp(u.uCalm!.value as number, stageState().motion === 'reduced' ? 1 : 0, 8, dt);
    u.uRatio!.value = Math.min(window.devicePixelRatio || 1, 2);
  });

  return (
    <>
      <Hall />
      <primitive object={dust.points} />
    </>
  );
}
