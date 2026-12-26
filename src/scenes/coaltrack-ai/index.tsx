'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  type Vector2,
  type Vector4,
} from 'three';
import { currentView, WORN } from '@/features/projects/coaltrack-ai/journey';
import { lamp } from '@/features/projects/coaltrack-ai/lamp';
import { mineFor } from '@/features/projects/coaltrack-ai/mine';
import { damp, progressBetween, smoothstep, Spring } from '@/lib/math';
import { getProgress, stage, stageLoop, useCompiled, useStageFrame } from '@/stage/hooks';
import { stageState } from '@/stage/store';
import { AREAS, createRock } from './rock';

/** The lens of the lamp on the metal helmet, in the helmet's own units. */
const LENS = new Vector3(-0.58, 0.08, 0.825);
const lens = new Vector3();

const GLOW = /* glsl */ `
varying vec2 vUv;
uniform float uAmount;
void main() {
  float d = length(vUv);
  vec3 c = vec3(1.0, 0.90, 0.70) * smoothstep(0.185, 0.10, d) * 0.95;
  c += vec3(1.0, 0.70, 0.34) * exp(-d * d * 34.0) * 0.6;
  c += vec3(1.0, 0.55, 0.20) * exp(-d * 5.2) * (1.0 - smoothstep(0.7, 1.0, d)) * 0.32;
  gl_FragColor = vec4(c * uAmount, 1.0);
  #include <colorspace_fragment>
}
`;

/** One lamp in the dark. It follows the pointer or the finger with some weight, like a head that turns. */
export default function CoalScene() {
  const world = useMemo(() => {
    const rock = createRock();
    const glow = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        name: 'lamp-glow',
        vertexShader:
          'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: GLOW,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { uAmount: { value: 0 } },
      }),
    );
    glow.renderOrder = 12;
    const root = new Group();
    root.add(rock, glow);
    root.visible = false;
    return { root, rock, glow };
  }, []);
  const canvas = useThree((state) => state.gl.domElement);
  const compiled = useCompiled(world.root);
  const light = useMemo(
    () => ({
      x: new Spring(0, 7, 0.86),
      y: new Spring(0, 7, 0.86),
      power: 0,
      seen: false,
      touch: false,
      at: { x: 0, y: 0 },
    }),
    [],
  );

  useEffect(() => {
    const move = (event: PointerEvent): void => {
      light.at = { x: event.clientX, y: event.clientY };
      light.touch = event.pointerType !== 'mouse';
      light.seen = true;
      lamp.aim = null;
      stageLoop.poke(900);
    };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerdown', move, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', move);
      stageLoop.hold('mine', false);
      for (const mesh of [world.rock, world.glow]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    };
  }, [world, light]);

  useStageFrame(({ time, dt, width, height, unitsPerPixel: unit }) => {
    const { root, rock, glow } = world;
    const { director } = stage;
    const { motion, phase, preview, tier } = stageState();
    const calm = motion === 'reduced';
    root.visible = Boolean(director) && compiled.current && !preview;
    stageLoop.hold('mine', root.visible && !calm && phase === 'idle');
    if (!root.visible || !director) return;

    const narrow = width < 768;
    const mine = mineFor(narrow);
    const p = calm ? 0 : getProgress('coal-descent');
    const box = document.querySelector('[data-mine]')?.getBoundingClientRect();
    const there = calm && box ? box.top < height * 0.8 : false;
    const wall = calm ? !there : p < WORN;
    const view = currentView(mine, calm, width, height);
    const u = rock.material.uniforms;

    /* 1. Where the light wants to go: a chosen sensor, the pointer, or slowly around by itself. */
    const aimed = lamp.aim?.isConnected ? lamp.aim.getBoundingClientRect() : null;
    let x = width * (wall ? 0.68 : 0.5);
    let y = height * (wall ? 0.44 : 0.5);
    if (aimed && aimed.top > -60 && aimed.top < height)
      [x, y] = [aimed.left + aimed.width / 2, aimed.bottom + 24];
    else if (light.seen) [x, y] = [light.at.x, light.at.y];
    else if (!calm) {
      x += Math.sin(time * 0.31) * width * 0.2;
      y += Math.sin(time * 0.47 + 1) * height * 0.16;
    }
    if (light.power === 0) {
      light.x.snap(x);
      light.y.snap(y);
    }
    light.x.step(x, dt);
    light.y.step(y, dt);
    light.power = damp(light.power, phase === 'departing' ? 0 : 1, phase === 'departing' ? 16 : 3.2, dt);

    (u.uWindow!.value as Vector2).set(width, height);
    u.uRatio!.value = canvas.width / Math.max(width, 1);
    if (wall) (u.uView!.value as Vector3).set(182, 66, Math.max(width / 150, height / 96));
    else (u.uView!.value as Vector3).set(view.x, view.y, view.scale);
    (u.uLevel!.value as Vector4[]).forEach((level, i) => {
      const { from, to, depth } = mine.levels[i]!;
      level.set(from, to, depth, 0);
    });
    const reach = Math.min(width, height) * (narrow ? 0.62 : 0.46);
    (u.uLamp!.value as Vector3).set(light.x.value, light.y.value, reach);
    u.uPower!.value = light.power;
    u.uTime!.value = calm ? 0 : time;
    u.uWall!.value = wall ? 1 : 0;
    u.uFine!.value = tier === 'low' ? 0 : 1;
    /* For the moment in which the helmet closes over the eyes. */
    u.uFade!.value = calm
      ? 1
      : 1 - smoothstep(0.165, WORN - 0.006, p) * (1 - smoothstep(WORN + 0.004, WORN + 0.055, p));
    /* The visitor rides in the cage. */
    u.uCage!.value = calm ? 100 : Math.min(200, Math.max(-1, view.y + 6));

    for (let i = 0; i < AREAS; i++) {
      const area = mine.areas[i];
      const state = lamp.zones[i];
      const zone = (u.uZone!.value as Vector4[])[i]!;
      if (!area) continue;
      zone.set(
        area.x,
        mine.levels[area.level]!.depth,
        damp(zone.z, state?.heat ?? 0, 5, dt),
        damp(zone.w, state?.selected ? 1 : 0, 6, dt),
      );
    }

    /* Rock behind a text steps back. */
    let quiet: DOMRect | null = null;
    let amount = 0;
    let most = 0;
    for (const element of document.querySelectorAll<HTMLElement>('[data-quiet]')) {
      const said = Number(element.dataset.said ?? 0);
      const rect = element.getBoundingClientRect();
      const seen = said * Math.max(Math.min(rect.bottom, height) - Math.max(rect.top, 0), 0) * rect.width;
      if (seen <= most) continue;
      [quiet, amount, most] = [rect, said, seen];
    }
    if (quiet)
      (u.uQuiet!.value as Vector4).set(
        quiet.left + quiet.width / 2,
        quiet.top + quiet.height / 2,
        quiet.width / 2,
        quiet.height / 2,
      );
    u.uQuietAmount!.value = quiet ? amount : damp(u.uQuietAmount!.value as number, 0, 6, dt);

    /* 2. The lamp on the helmet, as long as it is not yet on the visitor's head. */
    const worn = calm ? (there ? 1 : 0) : progressBetween(p, 0.1, WORN);
    lens.copy(LENS).applyMatrix4(director.metal.matrixWorld);
    const away = 8 / (8 - lens.z);
    const { scale } = director.transform;
    (u.uBeam!.value as Vector4).set(
      width / 2 + (lens.x * away) / unit,
      height / 2 - (lens.y * away) / unit,
      (0.16 * scale) / unit,
      wall && !director.morphing ? light.power * (1 - worn) : 0,
    );
    glow.visible = wall && director.metal.visible && !director.morphing;
    glow.position.copy(lens);
    glow.scale.setScalar(0.82 * scale);
    glow.material.uniforms.uAmount!.value = light.power * (1 - worn * 0.6);
  });

  return <primitive object={world.root} />;
}
