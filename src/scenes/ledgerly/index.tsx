'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector4,
  type CanvasTexture,
  type Texture,
} from 'three';
import { damp } from '@/lib/math';
import { stage, stageLoop, useCompiled, useStageFrame } from '@/stage/hooks';
import { linear } from '@/stage/metal/studioUniforms';
import { stageState } from '@/stage/store';
import { printReceipt } from './paper';

const NOISE = /* glsl */ `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float grain(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
`;

/** Everything below is measured in CSS pixels from the upper left corner of the window. */
const PAPER_VERTEX = /* glsl */ `
uniform vec4 uRect;    /* centre and size */
uniform vec2 uWindow;
uniform float uUnit;
varying vec2 vP;
varying float vLift;
void main() {
  vP = vec2(position.x + 0.5, 0.5 - position.y);
  float end = min(vP.y, 1.0 - vP.y) * uRect.w;
  /* Fresh from the roll, both ends still want to curl up. */
  float lift = exp(-end / 46.0);
  vLift = lift * (vP.y < 0.5 ? -1.0 : 1.0);
  vec2 px = uRect.xy + position.xy * vec2(uRect.z, -uRect.w);
  vec3 w = vec3((px.x - uWindow.x * 0.5) * uUnit, (uWindow.y * 0.5 - px.y) * uUnit, lift * 30.0 * uUnit);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}
`;
const PAPER_FRAGMENT = /* glsl */ `
uniform sampler2D uInk;
uniform vec4 uRect;
uniform vec3 uBar;     /* centre and brightness of the light */
uniform float uShown;
varying vec2 vP;
varying float vLift;
${NOISE}
void main() {
  vec2 px = vP * uRect.zw;
  /* Torn off along the little teeth of the printer. */
  float tooth = abs(fract(px.x / 13.0) - 0.5) * 13.0;
  float edge = min(px.y, uRect.w - px.y) - tooth;
  float alpha = smoothstep(-0.6, 0.6, edge) * uShown;
  if (alpha < 0.004) discard;

  float fibre = grain(px * vec2(0.55, 0.9)) * 0.5 + grain(px * 2.3) * 0.5;
  vec3 stock = vec3(0.905, 0.862, 0.760) * (0.965 + 0.055 * fibre);
  float ink = 1.0 - texture2D(uInk, vec2(vP.x, 1.0 - vP.y)).r;
  ink *= 0.90 + 0.10 * grain(px * 1.7 + 9.0);
  vec3 color = mix(stock, vec3(0.020, 0.024, 0.026), ink);

  /* Room light from the upper left, then the scanner's own light, which falls off quickly. */
  float room = 0.50 + 0.10 * (1.0 - vP.x) - 0.16 * vLift;
  float d = (uRect.y - uRect.w * 0.5 + px.y - uBar.y);
  float close = 1.0 / (1.0 + d * d / 1500.0), wide = 1.0 / (1.0 + d * d / 52000.0);
  vec3 lamp = vec3(0.93, 1.0, 0.95) * close * 1.05 + vec3(0.58, 1.0, 0.78) * wide * 0.34;
  /* Under the bar itself nothing is seen. */
  float under = smoothstep(13.0, 3.0, abs(d)) * uBar.z;
  color *= room + lamp * uBar.z;
  color *= 1.0 - 0.55 * under;
  gl_FragColor = vec4(color, alpha);
  #include <colorspace_fragment>
}
`;

const DESK_FRAGMENT = /* glsl */ `
uniform vec2 uWindow;
uniform float uRatio;
uniform vec3 uBar;
uniform float uReach;  /* half the length of the light */
uniform float uAt;     /* its middle, across the window */
uniform vec4 uPaper;
uniform float uShown;
uniform vec3 uGround;
${NOISE}
float box(vec2 p, vec2 half_) { vec2 d = abs(p) - half_; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
void main() {
  vec2 px = vec2(gl_FragCoord.x, uWindow.y * uRatio - gl_FragCoord.y) / uRatio;
  /* Brushed slate. */
  float tex = grain(px * vec2(0.03, 1.3)) * 0.6 + grain(px * vec2(0.9, 0.9)) * 0.4;
  vec3 color = uGround * (0.86 + 0.28 * tex);
  vec2 q = vec2(max(abs(px.x - uAt) - uReach, 0.0), px.y - uBar.y);
  float r = dot(q, q);
  color += vec3(0.055, 0.20, 0.125) * uBar.z * (0.62 / (1.0 + r / 5200.0) + 0.25 / (1.0 + r / 60000.0)) * (0.7 + 0.6 * tex);
  float shade = box(px - uPaper.xy - vec2(10.0, 18.0), uPaper.zw * 0.5 - 8.0);
  color *= 1.0 - 0.72 * uShown * smoothstep(46.0, -12.0, shade);
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;

/** The line of light under the bar. */
const LAMP_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform float uAmount;
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float ends = smoothstep(1.0, 0.93, abs(q.x));
  float core = exp(-q.y * q.y * 260.0), glow = exp(-abs(q.y) * 5.5) * (1.0 - abs(q.y));
  vec3 color = vec3(0.92, 1.0, 0.95) * core * 1.5 + vec3(0.18, 0.72, 0.45) * glow * 0.42;
  gl_FragColor = vec4(color * ends * uAmount, 1.0);
  #include <colorspace_fragment>
}
`;

interface Sheet {
  id: string;
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  element: HTMLElement | null;
  key: string;
}

function build(ground: string) {
  const plane = new PlaneGeometry(1, 1, 1, 64);
  const flat = { transparent: true, toneMapped: false, depthTest: false, depthWrite: false } as const;
  const sheet = (id: string): Sheet => {
    const mesh = new Mesh(
      plane,
      new ShaderMaterial({
        ...flat,
        name: 'receipt',
        vertexShader: PAPER_VERTEX,
        fragmentShader: PAPER_FRAGMENT,
        uniforms: {
          uInk: { value: null as Texture | null },
          uRect: { value: new Vector4() },
          uWindow: { value: new Vector2() },
          uUnit: { value: 0.004 },
          uBar: { value: [0, 0, 0] },
          uShown: { value: 1 },
        },
      }),
    );
    mesh.renderOrder = 3;
    mesh.frustumCulled = false;
    mesh.visible = false;
    return { id, mesh, element: null, key: '' };
  };
  const desk = new Mesh(
    plane,
    new ShaderMaterial({
      ...flat,
      name: 'desk',
      vertexShader: 'void main() { gl_Position = vec4(position.xy * 2.0, 0.999, 1.0); }',
      fragmentShader: DESK_FRAGMENT,
      uniforms: {
        uWindow: { value: new Vector2(1, 1) },
        uRatio: { value: 1 },
        uBar: { value: [0, 0, 0] },
        uReach: { value: 200 },
        uAt: { value: 0 },
        uPaper: { value: new Vector4() },
        uShown: { value: 0 },
        uGround: { value: linear(ground) },
      },
    }),
  );
  desk.renderOrder = -10;
  desk.frustumCulled = false;
  const lamp = new Mesh(
    plane,
    new ShaderMaterial({
      ...flat,
      name: 'lamp',
      blending: AdditiveBlending,
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: LAMP_FRAGMENT,
      uniforms: { uAmount: { value: 0 } },
    }),
  );
  lamp.renderOrder = 12;
  lamp.frustumCulled = false;
  const sheets = [sheet('reading'), sheet('claim')];
  const root = new Group();
  root.add(desk, ...sheets.map((item) => item.mesh), lamp);
  root.visible = false;
  return { root, desk, lamp, sheets, plane };
}

/** A desk, two receipts and one light. The metal itself is the lamp's housing. */
export default function LedgerlyScene() {
  const world = useMemo(() => build('#111513'), []);
  const canvas = useThree((state) => state.gl.domElement);
  const compiled = useCompiled(world.root);

  useEffect(() => {
    let live = true;
    void document.fonts.ready.then(() => {
      if (live) for (const sheet of world.sheets) sheet.key = '';
      stageLoop.poke();
    });
    return () => {
      live = false;
      for (const { element, mesh } of world.sheets) {
        element?.removeAttribute('data-drawn');
        (mesh.material.uniforms.uInk!.value as CanvasTexture | null)?.dispose();
        mesh.material.dispose();
      }
      world.desk.material.dispose();
      world.lamp.material.dispose();
      world.plane.dispose();
    };
  }, [world]);

  useStageFrame(({ dt, width, height, unitsPerPixel: unit }) => {
    const { root, desk, lamp, sheets } = world;
    const { director } = stage;
    const { phase, preview } = stageState();
    root.visible = Boolean(director) && compiled.current && !preview;
    if (!root.visible || !director) return;

    /* The light belongs to the bar. It is on as soon as the metal has become one. */
    const { position, scale } = director.transform;
    const away = 8 / (8 - position.z);
    const at = { x: width / 2 + (position.x * away) / unit, y: height / 2 - (position.y * away) / unit };
    const wanted = director.shape === 'bar' && !director.morphing && phase === 'idle' ? 1 : 0;
    const amount = lamp.material.uniforms.uAmount!;
    amount.value = damp(amount.value as number, wanted, wanted ? 7 : 14, dt);
    if (Math.abs(wanted - (amount.value as number)) > 0.01) stageLoop.poke();
    const half = (1.1 * scale) / unit;

    const u = desk.material.uniforms;
    (u.uWindow!.value as Vector2).set(width, height);
    u.uRatio!.value = canvas.width / Math.max(width, 1);
    u.uBar!.value = [at.x, at.y, amount.value];
    u.uReach!.value = half;
    u.uAt!.value = at.x;
    u.uShown!.value = 0;

    for (const sheet of sheets) {
      if (!sheet.element?.isConnected)
        sheet.element = document.querySelector<HTMLElement>(`[data-receipt="${sheet.id}"]`);
      const { element, mesh } = sheet;
      if (!element) continue;
      const rect = element.getBoundingClientRect();
      mesh.visible = phase !== 'departing' && rect.bottom > -80 && rect.top < height + 80;
      if (!mesh.visible) continue;
      const m = mesh.material.uniforms;
      const key = `${element.dataset.print} ${Math.round(rect.width)} ${Math.round(rect.height)}`;
      if (key !== sheet.key) {
        sheet.key = key;
        (m.uInk!.value as CanvasTexture | null)?.dispose();
        m.uInk!.value = printReceipt(element, Math.min(window.devicePixelRatio || 1, 2) * 1.25);
        element.dataset.drawn = 'true';
      }
      const place = m.uRect!.value as Vector4;
      place.set(rect.left + rect.width / 2, rect.top + rect.height / 2, rect.width, rect.height);
      (m.uWindow!.value as Vector2).set(width, height);
      m.uUnit!.value = unit;
      m.uBar!.value = [at.x, at.y, amount.value];
      (u.uPaper!.value as Vector4).copy(place);
      u.uShown!.value = 1;
    }

    lamp.position.set(position.x, position.y - 0.07 * scale, position.z + 0.02);
    lamp.scale.set(2.24 * scale, 110 * unit, 1);
    lamp.visible = amount.value > 0.004;
  });

  return <primitive object={world.root} />;
}
