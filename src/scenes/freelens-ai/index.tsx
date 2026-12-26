'use client';

import { useEffect, useMemo } from 'react';
import { Euler, Group, Mesh, Quaternion, Vector3, type Vector4 } from 'three';
import { nucleus, PHASE } from '@/features/projects/freelens-ai/nucleus';
import { clamp, damp, easeInOutCubic, lerp, progressBetween, smoothstep } from '@/lib/math';
import { getProgress, stage, stageLoop, useCompiled, useStageFrame } from '@/stage/hooks';
import { createChromeMaterial } from '@/stage/materials/chrome';
import { stageState } from '@/stage/store';
import { useTakeover } from '@/stage/takeover';
import { createPetal } from './petals';
import { createHeart, createThreads, SLOTS } from './threads';

const COUNT = { high: 1500, medium: 1000, low: 560 } as const;
const SHELLS = [
  { radius: 0.845, count: 6, thickness: 0.075, turn: 0, start: 0.05 },
  { radius: 0.66, count: 5, thickness: 0.055, turn: 0.5, start: 0.13 },
] as const;

const centre = new Vector3();
const home = new Vector3();
const spin = new Quaternion();
const hinge = new Quaternion();
const around = new Quaternion();
const euler = new Euler();
const UP = new Vector3(0, 1, 0);
const SIDE = new Vector3(1, 0, 0);
const pivot = new Vector3();
const out = new Vector3();

function build() {
  const chrome = createChromeMaterial({ tint: '#DAD2F2', rough: 0.05 });
  const petals = SHELLS.flatMap((shell) => {
    const geometry = createPetal(shell.radius, Math.PI / shell.count, 1.36, shell.thickness);
    return Array.from({ length: shell.count }, (_, i) => {
      const mesh = new Mesh(geometry, chrome);
      mesh.renderOrder = 4;
      mesh.frustumCulled = false;
      return { mesh, shell, i, angle: ((i + shell.turn) / shell.count) * Math.PI * 2 };
    });
  });
  const threads = createThreads(COUNT[stageState().tier], 44);
  const heart = createHeart();
  const root = new Group();
  root.add(...petals.map((petal) => petal.mesh), threads.threads, heart);
  root.visible = false;
  return {
    root,
    petals,
    threads,
    heart,
    dispose() {
      chrome.dispose();
      for (const { mesh } of petals) mesh.geometry.dispose();
      threads.geometry.dispose();
      threads.material.dispose();
      heart.geometry.dispose();
      heart.material.dispose();
    },
  };
}

/** Shells that open one after the other, and the light that was inside them. */
export default function FreelensScene() {
  const world = useMemo(() => build(), []);
  const compiled = useCompiled(world.root);
  const taken = useTakeover({ shape: 'core', ready: compiled });
  /** The part of the page the light is working in, and how far its threads have reached. */
  const field = useMemo(() => ({ element: null as HTMLElement | null, open: 0, stir: 0 }), []);

  useEffect(
    () => () => {
      stageLoop.hold('freelens', false);
      world.dispose();
    },
    [world],
  );

  useStageFrame(({ time, dt, width, height, unitsPerPixel: unit }) => {
    const { root, petals, threads, heart } = world;
    const { director } = stage;
    const { motion, preview, phase } = stageState();
    const calm = motion === 'reduced';
    root.visible = Boolean(director) && compiled.current && taken.current > 0 && !preview;
    stageLoop.hold('freelens', root.visible && !calm && phase === 'idle');
    if (!root.visible || !director) return;

    const p = calm ? 0 : getProgress('freelens-opening');
    const { position, rotation, scale } = director.transform;
    spin.setFromEuler(euler.set(rotation.x, rotation.y, rotation.z));

    /* Which part of the page is in front of the visitor. */
    let nearest: HTMLElement | null = null;
    let gap = Infinity;
    for (const element of document.querySelectorAll<HTMLElement>('[data-threads]')) {
      const spot = element.querySelector('[data-nucleus]')?.getBoundingClientRect();
      if (!spot) continue;
      const away = Math.abs(spot.top + spot.height / 2 - height / 2);
      if (away < gap) [nearest, gap] = [element, away];
    }
    if (nearest !== field.element) {
      field.element = nearest;
      field.open = 0;
    }
    const opening = field.element?.dataset.threads === 'problem';
    const spot = field.element?.querySelector('[data-nucleus]')?.getBoundingClientRect();
    if (!spot) return;

    /* 1. The shells. Each piece turns around a joint at the lower pole, then the whole flower lets go. */
    /* Without motion the core simply stays closed until the next part of the page is there. */
    const arrived = calm && spot.top < height * 0.7;
    const closed = opening && (calm ? !arrived : p < 0.52);
    for (const { mesh, shell, i, angle } of petals) {
      mesh.visible = closed;
      if (!closed) continue;
      const turn = easeInOutCubic(progressBetween(p, shell.start + i * 0.014, shell.start + 0.2 + i * 0.014));
      const go = progressBetween(p, shell.start + 0.15 + i * 0.01, shell.start + 0.37 + i * 0.01) ** 2;
      around.setFromAxisAngle(UP, angle);
      hinge.setFromAxisAngle(SIDE, turn * 1.32);
      pivot.set(0, -shell.radius, 0);
      /* Turning about the joint: the piece moves so that its lower end stays where it is. */
      mesh.quaternion.copy(spin).multiply(around).multiply(hinge);
      out.copy(pivot).applyQuaternion(hinge).negate().add(pivot);
      out.z += turn * 0.16 + go * 4.6;
      out.applyQuaternion(around).applyQuaternion(spin);
      mesh.position.copy(position).addScaledVector(out, scale);
      mesh.position.z += go * 2.2 * scale;
      mesh.scale.setScalar(scale);
    }

    /* 2. The middle: inside the core at first, then wherever the page wants it. */
    const free = !opening || arrived ? 1 : smoothstep(0.1, 0.44, p);
    home.set(
      (spot.left + spot.width / 2 - width / 2) * unit,
      (height / 2 - spot.top - spot.height / 2) * unit,
      0,
    );
    centre.copy(opening ? position : home).lerp(home, free);
    const size = lerp(0.44 * scale, (spot.width / 2) * unit, free);

    /* 3. What the threads are doing. */
    const u = threads.material.uniforms;
    const wanted = calm
      ? closed
        ? 0
        : 1
      : opening
        ? smoothstep(0.42, 0.72, p)
        : gap < height * 0.62
          ? 1
          : 0;
    field.open = opening ? wanted : damp(field.open, wanted, 2.2, dt);
    const since = (performance.now() - nucleus.since) / PHASE;
    const busy = !opening && nucleus.act !== 'rest' && since < 1.15;
    field.stir = damp(field.stir, busy ? 1 : opening ? 0.25 * free : 0, 5, dt);
    const targets = u.uTarget!.value as Vector4[];
    const states = u.uState!.value as Vector4[];
    const places = field.element!.querySelectorAll<HTMLElement>('[data-thread]');
    for (let slot = 0; slot < SLOTS; slot++) {
      const target = targets[slot]!;
      const state = states[slot]!;
      const place = places[slot];
      const box = place?.getBoundingClientRect();
      if (!place || !box || box.width === 0) {
        state.w = damp(state.w, 0, 6, dt);
        continue;
      }
      const middle = width / 2 + centre.x / unit;
      /* Threads end beside the words and never run through them. */
      const beneath = box.left < middle && box.right > middle;
      const x = beneath ? box.left - 28 : box.right < middle ? box.right + 16 : box.left - 16;
      target.set(
        (x - width / 2) * unit,
        (height / 2 - box.top - box.height / 2) * unit,
        beneath ? 1 : 0,
        Math.max(box.height / 2 - 6, 4) * unit,
      );
      const found = place.dataset.lit === 'found';
      const lit = place.hasAttribute('data-lit') ? (found && !calm ? smoothstep(0.76, 0.88, p) : 1) : 0;
      state.x = found ? lit : damp(state.x, lit, 5, dt);
      state.w = damp(state.w, 1, 3, dt);
      const goes = busy && nucleus.act === 'recall';
      const comes = busy && ((nucleus.act === 'reflect' && lit > 0) || (nucleus.act === 'retain' && lit > 0));
      state.y = goes ? clamp(since) : 0;
      state.z = comes ? clamp(since) : found && p > 0.8 && p < 0.99 ? progressBetween(p, 0.8, 0.98) : 0;
    }
    (u.uCentre!.value as Vector3).copy(centre);
    u.uSize!.value = size * (1 + field.stir * 0.1);
    u.uTime!.value = calm ? 3 : time;
    u.uOpen!.value = field.open;
    u.uStir!.value = field.stir;
    u.uAmount!.value = taken.current * (closed && p < 0.1 ? 1.5 : 1);
    heart.position.copy(centre);
    heart.scale.setScalar(size * lerp(2.4, 3.3, free));
    heart.material.uniforms.uAmount!.value = taken.current;
    heart.material.uniforms.uStir!.value = field.stir;
  });

  return <primitive object={world.root} />;
}
