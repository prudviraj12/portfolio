'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { city, layOut, level, MONTHS, plan } from '@/features/coding/city';
import type { Day } from '@/lib/stats';
import { clamp, damp, seeded, smoothstep, Spring } from '@/lib/math';
import { getProgress, placeOf, readRect, stage, stageLoop, useCompiled, useStageFrame } from '@/stage/hooks';
import { linear } from '@/stage/metal/studioUniforms';
import { stageState } from '@/stage/store';

/** Height of the busiest day, in plots. */
const TALL = 9.5;

const VERTEX = /* glsl */ `
attribute vec4 aPlot;    /* x, z, height, seed */
attribute vec4 aFrom;    /* place in the sign that breaks up, and when it leaves */
attribute float aIndex;
uniform float uBuilt;
uniform float uSelected;
uniform float uTime;
varying vec3 vPlace;
varying vec3 vNormalL;
varying vec2 vWall;
varying float vStrength;
varying float vSeed;
varying float vChosen;
varying float vFog;
void main() {
  float t = clamp(uBuilt * 1.7 - aFrom.w * 0.7, 0.0, 1.0);
  float fly = smoothstep(0.0, 0.62, t), grow = smoothstep(0.55, 1.0, t);
  float high = mix(0.62, 0.10 + aPlot.z, grow);
  vec2 foot = vec2(0.70 + 0.14 * fract(aPlot.w * 7.0), 0.70 + 0.14 * fract(aPlot.w * 13.0));
  vec3 p = position * vec3(foot.x, high, foot.y);
  vec3 to = vec3(aPlot.x, high * 0.5, aPlot.y);
  /* Pieces tumble while they fly and are straight when they land. */
  float turn = (1.0 - fly) * (aPlot.w * 6.0 + uTime * 0.25);
  float c = cos(turn), s = sin(turn);
  vec3 n = normal;
  p.xy = mat2(c, s, -s, c) * p.xy; n.xy = mat2(c, s, -s, c) * n.xy;
  vec3 at = mix(aFrom.xyz, to, fly);
  at.y += sin(fly * 3.14159) * (1.5 + aPlot.w * 2.0);
  p += at;
  vPlace = p;
  vNormalL = n;
  vWall = abs(normal.x) > 0.5 ? vec2(position.z * foot.y, (position.y + 0.5) * high) : vec2(position.x * foot.x, (position.y + 0.5) * high);
  vStrength = aPlot.z / ${TALL.toFixed(1)};
  vSeed = aPlot.w;
  vChosen = 1.0 - step(0.5, abs(aIndex - uSelected));
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  vFog = -view.z;
  gl_Position = projectionMatrix * view;
}
`;
const FRAGMENT = /* glsl */ `
uniform float uShown;
uniform float uBuilt;
uniform vec2 uDepth;
uniform vec3 uCyan;
uniform vec3 uGold;
varying vec3 vPlace;
varying vec3 vNormalL;
varying vec2 vWall;
varying float vStrength;
varying float vSeed;
varying float vChosen;
varying float vFog;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec3 n = normalize(vNormalL);
  float roof = smoothstep(0.5, 0.9, n.y);
  vec3 tone = mix(uCyan, uGold, vChosen);
  /* Dark walls that catch a little of the sky and of the street below. */
  float sky = 0.55 + 0.45 * n.y, side = 0.5 + 0.5 * dot(n, normalize(vec3(-0.6, 0.2, 0.75)));
  vec3 color = vec3(0.008, 0.021, 0.026) * (0.6 + 1.2 * side) + vec3(0.012, 0.030, 0.036) * sky * roof;
  color += tone * 0.055 * exp(-vWall.y * 1.4) * (1.0 - roof);
  /* Windows: the busier the day, the more of them are lit. */
  vec2 cell = vec2(vWall.x * 5.2 + 8.0, vWall.y * 3.4);
  vec2 id = floor(cell), q = fract(cell);
  float aa = clamp(fwidth(cell.y) * 1.5, 0.0, 1.0);
  float pane = smoothstep(0.14, 0.26, q.x) * smoothstep(0.88, 0.76, q.x) * smoothstep(0.20, 0.32, q.y) * smoothstep(0.84, 0.72, q.y);
  pane = mix(pane, 0.34, aa);
  float on = step(hash(id + vSeed * 91.0 + n.xz * 7.0), 0.22 + vStrength * 0.75);
  on = mix(on, 0.22 + vStrength * 0.75, aa);
  float lit = pane * on * (1.0 - roof) * step(0.02, vStrength) * (0.45 + 0.75 * hash(id + 3.7));
  color += mix(tone, vec3(0.85, 0.97, 1.0), 0.32) * lit * (0.55 + vStrength * 1.05);
  /* An edge of light around every roof. */
  color += tone * roof * (0.05 + vStrength * 0.42);
  color += tone * vChosen * (0.10 + 0.5 * roof);
  /* While it is still part of the sign it shines like metal. */
  float loose = 1.0 - smoothstep(0.1, 0.7, uBuilt);
  color += vec3(0.30, 0.42, 0.46) * pow(clamp(side, 0.0, 1.0), 3.0) * loose * 0.5;
  color *= mix(1.0, 0.16, smoothstep(uDepth.x, uDepth.y, vFog));
  gl_FragColor = vec4(color * uShown, uShown);
  #include <colorspace_fragment>
}
`;

/** The names of the months lie on the street in front of their district. */
function drawNames(months: { date: string }[]): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 96 * 12;
  const g = canvas.getContext('2d')!;
  const family = getComputedStyle(document.body).fontFamily;
  g.fillStyle = '#fff';
  g.font = `600 70px ${family}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  months.forEach(({ date }, i) => {
    const month = MONTHS[Number(date.slice(5, 7)) - 1]!;
    g.fillText(
      date.slice(5, 7) === '01' || i === 0 ? `${month} ${date.slice(0, 4)}` : month,
      512,
      96 * i + 50,
    );
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Points on the strokes of the sign, so the city is made of what the sign was made of. */
function signPoint(t: number, random: () => number): [number, number, number] {
  const strokes: [number, number, number, number][] = [
    [-4.4, 3.4, -8.2, 0],
    [-8.2, 0, -4.4, -3.4],
    [1.5, 4, -1.5, -4],
    [4.4, 3.4, 8.2, 0],
    [8.2, 0, 4.4, -3.4],
  ];
  const [ax, ay, bx, by] = strokes[Math.min(4, Math.floor(t * 5))]!;
  const k = (t * 5) % 1;
  return [
    ax + (bx - ax) * k + (random() - 0.5) * 1.1,
    9 + ay + (by - ay) * k + (random() - 0.5) * 1.1,
    (random() - 0.5) * 1.6,
  ];
}

function build(days: readonly Day[]) {
  const random = seeded(404);
  const { plots, months } = layOut(days);
  const max = Math.max(...days.map((day) => day.count), 1);
  const count = days.length;
  const plot = new Float32Array(count * 4);
  const from = new Float32Array(count * 4);
  const index = new Float32Array(count);
  plots.forEach(({ x, z }, i) => {
    plot.set([x, z, days[i]!.count ? 0.45 + level(days[i]!.count, max) * (TALL - 0.45) : 0, random()], i * 4);
    from.set([...signPoint(((i * 131) % count) / count, random), random()], i * 4);
    index[i] = i;
  });
  const box = new BoxGeometry(1, 1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = box.index;
  geometry.setAttribute('position', box.getAttribute('position'));
  geometry.setAttribute('normal', box.getAttribute('normal'));
  geometry.setAttribute('aPlot', new InstancedBufferAttribute(plot, 4));
  geometry.setAttribute('aFrom', new InstancedBufferAttribute(from, 4));
  geometry.setAttribute('aIndex', new InstancedBufferAttribute(index, 1));
  geometry.instanceCount = count;
  const colours = { uCyan: { value: linear('#37d7ee') }, uGold: { value: linear('#ffc266') } };
  const towers = new Mesh(
    geometry,
    new ShaderMaterial({
      name: 'city',
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      toneMapped: false,
      uniforms: {
        ...colours,
        uBuilt: { value: 0 },
        uSelected: { value: 0 },
        uTime: { value: 0 },
        uShown: { value: 0 },
        uDepth: { value: [6, 11] },
      },
    }),
  );
  towers.frustumCulled = false;
  towers.renderOrder = 4;

  const flat = {
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
  } as const;
  const vertexShader =
    'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const ground = new Mesh(
    new PlaneGeometry(56, 46).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      ...flat,
      name: 'streets',
      vertexShader,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uShown;
        uniform float uTime;
        uniform vec3 uCyan;
        void main() {
          vec2 p = (vUv - 0.5) * vec2(56.0, 46.0);
          float far = length(p / vec2(28.0, 23.0));
          float fade = smoothstep(1.0, 0.25, far);
          /* A fine survey grid, and a soft pool of light under the whole town. */
          vec2 g = abs(fract(p + 0.5) - 0.5);
          vec2 w = fwidth(p) * 0.9;
          float line = max(smoothstep(w.x, 0.0, 0.5 - g.x), smoothstep(w.y, 0.0, 0.5 - g.y));
          vec3 c = uCyan * (line * 0.028 + 0.020 * smoothstep(0.85, 0.0, far));
          gl_FragColor = vec4(c * fade * uShown, 1.0);
          #include <colorspace_fragment>
        }`,
      uniforms: { uShown: { value: 0 }, uTime: { value: 0 }, uCyan: colours.uCyan },
    }),
  );
  ground.renderOrder = 2;
  const names = drawNames(months);
  const signs = months.map(({ x, z }, i) => {
    const plane = new PlaneGeometry(8, 0.75).rotateX(-Math.PI / 2);
    const uv = plane.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / 12);
    const mesh = new Mesh(
      plane,
      new ShaderMaterial({
        ...flat,
        name: 'street-names',
        vertexShader,
        fragmentShader:
          'varying vec2 vUv; uniform sampler2D uMap; uniform float uShown; void main() { gl_FragColor = vec4(vec3(0.42, 0.80, 0.88) * texture2D(uMap, vUv).a * uShown * 0.62, 1.0);\n#include <colorspace_fragment>\n}',
        uniforms: { uMap: { value: names }, uShown: { value: 0 } },
      }),
    );
    mesh.position.set(x, 0.02, z);
    mesh.renderOrder = 3;
    return mesh;
  });
  /* A thin shaft of light over the chosen day. */
  const shaft = new Mesh(
    new PlaneGeometry(0.9, 16).translate(0, 8, 0),
    new ShaderMaterial({
      ...flat,
      name: 'shaft',
      vertexShader,
      fragmentShader:
        'varying vec2 vUv; uniform float uShown; void main() { float a = exp(-pow((vUv.x - 0.5) * 7.0, 2.0)) * pow(1.0 - vUv.y, 1.6); gl_FragColor = vec4(vec3(1.0, 0.72, 0.32) * a * uShown * 0.55, 1.0);\n#include <colorspace_fragment>\n}',
      uniforms: { uShown: { value: 0 } },
    }),
  );
  shaft.renderOrder = 6;
  const root = new Group();
  root.add(ground, ...signs, towers, shaft);
  root.visible = false;
  return {
    root,
    towers,
    ground,
    signs,
    shaft,
    plots,
    heights: Array.from({ length: count }, (_, i) => plot[i * 4 + 2]!),
    dispose() {
      box.dispose();
      names.dispose();
      for (const mesh of [towers, ground, shaft, ...signs]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}

/** The sign breaks up into 365 pieces, and the pieces become a city: one building for every day. */
export default function CodingScene() {
  const days = city((state) => state.days);
  return days.length ? <City key={`${days.length}-${days.at(-1)!.date}`} days={days} /> : null;
}

const probe = new Vector3();

function City({ days }: { days: readonly Day[] }) {
  const world = useMemo(() => build(days), [days]);
  const camera = useThree((state) => state.camera);
  const compiled = useCompiled(world.root);
  const motion = useMemo(
    () => ({ angle: new Spring(city.getState().angle, 9, 1), shaft: new Vector3(), shown: 0 }),
    [],
  );

  useEffect(() => {
    const dissolve = (): number =>
      compiled.current && !stageState().preview && stageState().motion === 'full'
        ? clamp(getProgress('coding-city') * 5)
        : 0;
    stage.dissolve = dissolve;
    /* The building whose roof is closest to a point of the window, if any is close. */
    plan.pick = (x, y) => {
      if (!world.root.visible) return null;
      let best: number | null = null;
      let near = 34;
      world.plots.forEach((plot, i) => {
        for (const share of [1, 0.4]) {
          probe.set(plot.x, world.heights[i]! * share, plot.z);
          world.root.localToWorld(probe).project(camera);
          const away = Math.hypot(
            ((probe.x + 1) / 2) * innerWidth - x,
            ((1 - probe.y) / 2) * innerHeight - y,
          );
          /* Of two that are equally close, the one in front. */
          const score = away + probe.z * 6;
          if (score < near) [best, near] = [i, score];
        }
      });
      return best;
    };
    stageLoop.poke();
    return () => {
      if (stage.dissolve === dissolve) stage.dissolve = null;
      plan.pick = null;
      world.dispose();
    };
  }, [world, compiled, camera]);

  useStageFrame(({ time, dt, width, height, unitsPerPixel: unit }) => {
    const { root, towers, ground, signs, shaft, plots, heights } = world;
    const marker = placeOf('city');
    const { motion: preference, phase, preview } = stageState();
    const calm = preference === 'reduced';
    const progress = calm ? 1 : getProgress('coding-city');
    const wanted = compiled.current && marker && !preview && phase !== 'departing' && progress > 0.01 ? 1 : 0;
    motion.shown = calm ? wanted : damp(motion.shown, wanted, phase === 'departing' ? 18 : 6, dt);
    if (Math.abs(motion.shown - wanted) > 0.01) stageLoop.poke();
    root.visible = Boolean(marker) && motion.shown > 0.01;
    if (!root.visible || !marker) return;

    const rect = readRect(marker);
    const built = calm ? 1 : clamp((progress - 0.04) / 0.72);
    if (built < 1 && built > 0) stageLoop.poke();
    const state = city.getState();
    const angle = calm ? state.angle : motion.angle.step(state.angle, dt);
    if (Math.abs(angle - state.angle) > 0.001) stageLoop.poke();

    /* The town is about 34 plots wide when it is turned. It fills its place in the page, seen from a low hill. */
    const scale = Math.min(rect.width / 37, rect.height / 23) * unit;
    root.scale.setScalar(scale);
    root.position.set((rect.x - width / 2) * unit, (height / 2 - rect.y - rect.height * 0.14) * unit, 0);
    root.rotation.set(0.5 - 0.2 * (1 - smoothstep(0, 1, built)), angle * smoothstep(0.3, 1, built), 0);

    const u = towers.material.uniforms;
    u.uBuilt!.value = built;
    u.uSelected!.value = state.selected;
    u.uTime!.value = calm ? 0 : time;
    u.uShown!.value = motion.shown;
    u.uDepth!.value = [8 - scale * 4, 8 + scale * 24];
    const settled = smoothstep(0.55, 1, built) * motion.shown;
    ground.material.uniforms.uShown!.value = settled;
    for (const sign of signs) sign.material.uniforms.uShown!.value = settled;
    const plot = plots[state.selected];
    shaft.visible = Boolean(plot) && settled > 0.01;
    if (plot) {
      probe.set(plot.x, heights[state.selected]! + 0.1, plot.z);
      if (calm || motion.shaft.lengthSq() === 0) motion.shaft.copy(probe);
      motion.shaft.lerp(probe, 1 - Math.exp(-12 * dt));
      if (motion.shaft.distanceToSquared(probe) > 0.001) stageLoop.poke();
      shaft.position.copy(motion.shaft);
      /* Always turned towards the visitor. */
      shaft.rotation.y = -root.rotation.y;
      shaft.material.uniforms.uShown!.value = settled;
    }
  });

  return <primitive object={world.root} />;
}
