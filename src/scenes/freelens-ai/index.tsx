'use client';

import { useEffect, useMemo } from 'react';
import { Euler, Group, Mesh, Quaternion, Vector3, type Vector4 } from 'three';
import { cut, nucleus, PHASE } from '@/features/projects/freelens-ai/nucleus';
import {
  clamp,
  damp,
  easeInOutCubic,
  easeOutCubic,
  lerp,
  progressBetween,
  seeded,
  smoothstep,
  Spring,
} from '@/lib/math';
import { Backdrop } from '@/stage/Backdrop';
import { getProgress, placeOf, stage, stageLoop, useCompiled, useStageFrame } from '@/stage/hooks';
import { createChromeMaterial } from '@/stage/materials/chrome';
import { stageState } from '@/stage/store';
import { useTakeover } from '@/stage/takeover';
import { CALM_PLACES, createAir, createFibres, createNetwork } from './fibres';
import { createPetal } from './petals';
import { createRoom, ROOM } from './room';
import { createCut, createRing, WALL } from './shells';
import { createTablets } from './tablets';
import { createHeart, createThreads, SLOTS } from './threads';

const THREADS = { high: 1500, medium: 1000, low: 560 } as const;
const BODIES = { high: 92, medium: 76, low: 46 } as const;
const SHELLS = [
  { radius: 0.845, count: 6, thickness: 0.075, turn: 0, start: 0.05 },
  { radius: 0.66, count: 5, thickness: 0.055, turn: 0.5, start: 0.13 },
] as const;
/** Half of the window's height on the plane of the page, in units. */
const HALF = 1.7005;
/** Fibres that leave the heart, and fibres behind each memory. */
const ARMS = 13;
const ROOTS = 3;

/** How the room looks in each part of the page. The far light has a place, a strength and a size. */
const MOODS = {
  opening: { far: [1.25, -0.75, 0.32, 1.0], ambient: 0.13, stores: 0, network: 1 },
  demo: { far: [-1.35, 0.95, 0.42, 0.9], ambient: 0.2, stores: 0, network: 1 },
  section: { far: [1.5, 0.55, 0.34, 0.9], ambient: 0.17, stores: 0, network: 0.85 },
  stores: { far: [0.2, 0.42, 0.55, 1.1], ambient: 0.1, stores: 1, network: 0.55 },
  lessons: { far: [-1.2, -0.2, 0.46, 1.0], ambient: 0.24, stores: 0, network: 1 },
  end: { far: [-0.9, 1.25, 0.26, 1.0], ambient: 0.1, stores: 0, network: 0 },
} as const;
type Mood = keyof typeof MOODS;

const centre = new Vector3();
const home = new Vector3();
const spin = new Quaternion();
const hinge = new Quaternion();
const around = new Quaternion();
const turned = new Quaternion();
const euler = new Euler();
const UP = new Vector3(0, 1, 0);
const SIDE = new Vector3(1, 0, 0);
const pivot = new Vector3();
const out = new Vector3();
const spot = new Vector3();
const goal = new Vector3();
const [A, B, C, D] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

/** A point on the curve through four control points. */
function along(t: number, target: Vector3): Vector3 {
  const e = 1 - t;
  return target
    .copy(A)
    .multiplyScalar(e * e * e)
    .addScaledVector(B, 3 * e * e * t)
    .addScaledVector(C, 3 * e * t * t)
    .addScaledVector(D, t * t * t);
}

/** The same memory always has the same roots. */
function numbersOf(text: string): number[] {
  let sum = 7;
  for (const letter of text) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
  const random = seeded(sum);
  return Array.from({ length: ROOTS * 4 }, random);
}

function build() {
  const { tier } = stageState();
  const air = createAir();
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
  const threads = createThreads(THREADS[tier], 44);
  const heart = createHeart();
  const network = createNetwork(air, BODIES[tier]);
  const fibres = createFibres(air, ARMS + SLOTS * ROOTS, 26, false);
  const tablets = createTablets(air, 56);
  const section = createCut();
  const rings = [createRing(1.4, 0.085, 0.05), createRing(1.2, 0.05, 0.07)].map((geometry) => {
    const mesh = new Mesh(geometry, chrome);
    mesh.renderOrder = 4;
    mesh.frustumCulled = false;
    return mesh;
  });

  /* The core itself. It gives its place back to the metal when the visitor leaves. */
  const core = new Group();
  core.add(...petals.map((petal) => petal.mesh), threads.threads, heart);
  /* Everything that belongs to the place around it. */
  const place = new Group();
  place.add(
    network.fibres,
    network.beads,
    fibres.mesh,
    tablets.mesh,
    section.upper,
    section.lower,
    section.own,
    section.other,
    ...rings,
  );
  const root = new Group();
  root.add(core, place);
  core.visible = place.visible = false;

  const random = seeded(5);
  /** Where the arms of the heart lead. Some pass close by the visitor, most of them go far into the room. */
  const arms = Array.from({ length: ARMS }, (_, i) => {
    const angle = ((i + 0.25 + random() * 0.5) / ARMS) * Math.PI * 2;
    const far = i % 4 === 1 ? 1 + random() * 1.4 : -2.5 - random() * 6.5;
    const reach = (far > 0 ? 2.6 : 3.4) + random() * 2.2;
    return {
      end: new Vector3(Math.cos(angle) * reach * 1.25, Math.sin(angle) * reach * 0.8, far),
      bow: (random() - 0.5) * 1.3,
      seed: random(),
    };
  });
  const grains = Array.from({ length: 38 }, (_, i) => {
    const own = i < 26;
    const share = own ? i / 26 : (i - 26) / 12;
    const y = 1 - 2 * ((share * 0.97 + 0.03) % 1);
    const flat = Math.sqrt(1 - y * y);
    const angle = i * 2.39996;
    const r = 0.46 + random() * 0.36;
    return {
      own,
      recalled: own && [3, 7, 11, 16, 21].includes(i),
      at: new Vector3(Math.cos(angle) * flat, y, Math.sin(angle) * flat).multiplyScalar(r),
      seed: random(),
    };
  });
  return {
    root,
    core,
    place,
    air,
    petals,
    threads,
    heart,
    fibres,
    tablets,
    section,
    rings,
    arms,
    grains,
    roots: new Map<string, number[]>(),
    dispose() {
      chrome.dispose();
      for (const { mesh } of petals) mesh.geometry.dispose();
      for (const ring of rings) ring.geometry.dispose();
      threads.geometry.dispose();
      threads.material.dispose();
      heart.geometry.dispose();
      heart.material.dispose();
      network.dispose();
      fibres.dispose();
      tablets.dispose();
      section.dispose();
    },
  };
}

/** What eases from one frame to the next. */
const start = () => ({
  /** The part of the page the light is working in. */
  element: null as HTMLElement | null,
  /** How far its threads have reached. */
  open: 0,
  stir: 0,
  /** The way from the last place to this one. */
  from: new Vector3(),
  fromSize: 0,
  settled: 1,
  size: 0,
  power: 1,
  arms: 0,
  amount: 0,
  ambient: 0,
  stores: 0,
  network: 1,
  far: [1.25, -0.75, 0, 1],
  checked: 0,
  gather: 0,
  carried: 0,
  rings: 0,
  act: 'rest' as string,
  turns: [new Spring(0, 6.5, 0.72), new Spring(0, 5.2, 0.7)] as const,
  aim: [0, 0] as [number, number],
  lit: new Float32Array(SLOTS),
  wanted: new Float32Array(SLOTS),
});

/** The mind of an agency: a light with shells, and a network of memories that goes on behind the whole page. */
export default function FreelensScene() {
  const world = useMemo(() => build(), []);
  const room = useMemo(() => createRoom(), []);
  const compiled = useCompiled(world.root);
  const taken = useTakeover({ shape: 'core', ready: compiled });
  const field = useMemo(() => start(), []);

  useEffect(
    () => () => {
      stageLoop.hold('freelens', false);
      world.dispose();
    },
    [world],
  );

  useStageFrame(({ time, dt, width, height, unitsPerPixel: unit }) => {
    const { core, place, air, petals, threads, heart, fibres, tablets, section, rings } = world;
    const { director } = stage;
    const { motion, preview, phase } = stageState();
    const calm = motion === 'reduced';
    place.visible = Boolean(director) && compiled.current;
    core.visible = place.visible && taken.current > 0 && !preview;
    stageLoop.hold('freelens', place.visible && !calm && phase === 'idle');
    if (!place.visible || !director) return;

    const now = calm ? 3 : time;
    const p = calm ? 0 : getProgress('freelens-opening');
    /** Damped, or finished at once for visitors who asked for calm. */
    const ease = (value: number, wanted: number, speed: number): number =>
      calm ? wanted : damp(value, wanted, speed, dt);
    const placeAt = (x: number, y: number, target: Vector3): Vector3 =>
      target.set((x - width / 2) * unit, (height / 2 - y) * unit, 0);
    const { position, rotation, scale } = director.transform;
    spin.setFromEuler(euler.set(rotation.x, rotation.y, rotation.z));

    /* Which part of the page is in front of the visitor. */
    let nearest: HTMLElement | null = null;
    let gap = Infinity;
    for (const element of document.querySelectorAll<HTMLElement>('[data-threads]')) {
      const box = element.querySelector('[data-nucleus]')?.getBoundingClientRect();
      if (!box) continue;
      const away = Math.abs(box.top + box.height / 2 - height / 2);
      if (away < gap) [nearest, gap] = [element, away];
    }
    let mood: Mood = 'opening';
    for (const zone of document.querySelectorAll<HTMLElement>('[data-zone]')) {
      const box = zone.getBoundingClientRect();
      if (box.top < height * 0.62) mood = zone.dataset.zone as Mood;
      if (mood === 'lessons' && zone.dataset.zone === 'lessons' && box.bottom < height * 0.5) mood = 'end';
    }
    const kind = nearest?.dataset.threads ?? 'problem';
    const opening = kind === 'problem';
    const box = nearest?.querySelector('[data-nucleus]')?.getBoundingClientRect();
    if (!nearest || !box) return;

    /* 1. The shells. Each piece turns around a joint at the lower pole, then the whole flower lets go. */
    /* Without motion the core simply stays closed until the next part of the page is there. */
    const arrived = calm && box.top < height * 0.7;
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

    /* 2. The heart: inside the core at first, then wherever the page wants it. It flies from place to place. */
    const free = !opening || arrived ? 1 : smoothstep(0.1, 0.44, p);
    placeAt(box.left + box.width / 2, box.top + box.height / 2, home);
    if (opening) home.lerp(position, 1 - free);
    const wide = lerp(0.44 * scale, (box.width / 2) * unit, free);
    if (nearest !== field.element) {
      if (field.element && !calm) {
        field.from
          .copy(centre)
          .sub(home)
          .clampLength(0, HALF * 2.4);
        field.fromSize = field.size;
        field.settled = 0;
      } else field.settled = 1;
      field.element = nearest;
      field.open = 0;
      field.lit.fill(0);
    }
    field.settled = field.settled > 0.995 ? 1 : damp(field.settled, 1, 4.6, dt);
    const flight = 1 - field.settled;
    centre.copy(home).addScaledVector(field.from, flight * flight);
    centre.z =
      Math.sin(field.settled * Math.PI) * -0.5 * Math.min(field.from.length(), 1) * (flight > 0 ? 1 : 0);
    field.size = lerp(field.fromSize, wide, field.settled);
    const size = field.size;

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
    field.open = opening ? wanted : ease(field.open, wanted, 2.6);
    const since = (performance.now() - nucleus.since) / PHASE;
    const working = kind === 'demo' && nucleus.act !== 'rest' && since < 1.15;
    field.stir = damp(field.stir, working ? 1 : opening ? 0.25 * free : 0, 5, dt);
    const targets = u.uTarget!.value as Vector4[];
    const states = u.uState!.value as Vector4[];
    const places = nearest.querySelectorAll<HTMLElement>('[data-thread]');
    const middle = width / 2 + centre.x / unit;
    let strands = 0;
    tablets.begin();
    /** Write one of the fibres that change. The control points are in A, B, C and D. */
    const strand = (
      radius: number,
      taper: number,
      seed: number,
      bright: number,
      grown: number,
      lit: number,
    ) => {
      const i = strands++;
      [A, B, C, D].forEach((point, k) => fibres.points[k]!.setXYZ(i, point.x, point.y, point.z));
      fibres.form.setXYZW(i, radius, taper, seed, bright);
      fibres.life.setXYZW(i, grown, -9, lit, 0);
    };

    for (let slot = 0; slot < SLOTS; slot++) {
      const target = targets[slot]!;
      const state = states[slot]!;
      const node = places[slot];
      const rect = node?.getBoundingClientRect();
      if (!node || !rect || rect.width === 0) {
        state.w = damp(state.w, 0, 6, dt);
        field.lit[slot] = 0;
        continue;
      }
      /* Threads end beside the words and never run through them. */
      const beneath = rect.left < middle && rect.right > middle;
      const x = beneath ? rect.left - 14 : rect.right < middle ? rect.right + 5 : rect.left - 5;
      target.set(
        (x - width / 2) * unit,
        (height / 2 - rect.top - rect.height / 2) * unit,
        beneath ? 1 : 0,
        Math.max(rect.height / 2 - 12, 4) * unit,
      );
      const found = node.dataset.lit === 'found';
      const lit = node.hasAttribute('data-lit') ? (found && !calm ? smoothstep(0.76, 0.88, p) : 1) : 0;
      const near = lit || !node.matches(':hover') ? 0 : 0.45;
      state.x = found ? lit : ease(state.x, Math.max(lit, near), 7);
      state.w = ease(state.w, 1, 3);
      const goes = working && nucleus.act === 'recall';
      const comes =
        working && ((nucleus.act === 'reflect' && lit > 0) || (nucleus.act === 'retain' && lit > 0));
      state.y = goes ? clamp(since) : 0;
      state.z = comes ? clamp(since) : found && p > 0.8 && p < 0.99 ? progressBetween(p, 0.8, 0.98) : 0;

      if (kind === 'lessons') {
        /* What the answer stands on. */
        placeAt(rect.left + rect.width / 2, rect.top + rect.height / 2, spot);
        turned.setFromEuler(
          euler.set(
            Math.sin(now * 0.4 + slot) * 0.16,
            -0.42 + Math.sin(now * 0.3 + slot * 2) * 0.16,
            0.05 * (slot - 2),
          ),
        );
        tablets.add(spot, turned, (rect.width / 1.44) * unit, 0.9 * field.open, field.open);
        continue;
      }
      if (kind !== 'demo' || beneath) continue;

      /* Behind every memory there are roots that go down into the network. A brief wakes the ones it needs. */
      const calls = node.hasAttribute('data-wanted') ? 1 : 0;
      field.wanted[slot] = ease(field.wanted[slot]!, calls || lit ? 1 : 0, calls ? 7 : 3);
      field.lit[slot] = ease(field.lit[slot]!, lit, 6);
      const awake = Math.max(field.wanted[slot]!, near * 0.7);
      let numbers = world.roots.get(node.id);
      if (!numbers) world.roots.set(node.id, (numbers = numbersOf(node.id)));
      const side = rect.right < middle ? -1 : 1;
      placeAt(side < 0 ? rect.left + 26 : rect.right - 26, rect.top + rect.height / 2, A);
      A.z = -0.12;
      for (let k = 0; k < ROOTS; k++) {
        const [a, b, c, d] = numbers.slice(k * 4, k * 4 + 4) as [number, number, number, number];
        const lean = (k - 1 + (a - 0.5) * 0.8) * 1.1;
        B.set(A.x + side * 0.55, A.y + lean * 0.12, -1.0);
        C.set(A.x + side * (0.9 + b), A.y + lean * 0.9, -3.4 - c);
        D.set(A.x + side * (1.2 + b * 2.4), A.y + lean * 2.0, -6.2 - d * 3);
        strand(0.0085, 0.2, a, 0.9 + awake * 0.6, field.open, awake * 0.34);
        if (awake < 0.05) continue;
        /* Memories travel up the roots while they are being recalled, and a few keep coming afterwards. */
        for (let n = 0; n < 2; n++) {
          const late = (k * 0.33 + n * 0.5 + b * 0.2) % 1;
          const rush = calls ? clamp(since * 1.5 - late * 0.42) : 0;
          const way = calls ? 1 - easeInOutCubic(rush) : 1 - ((now * 0.09 + late) % 1);
          if (calls && (rush <= 0 || rush >= 1)) continue;
          if (!calls && n > 0) continue;
          along(way * 0.92, spot);
          turned.setFromEuler(
            euler.set(
              0.3 * Math.sin(now + late * 9),
              side * -0.5 + 0.4 * Math.sin(now * 0.7 + late * 5),
              0.2 * lean,
            ),
          );
          tablets.add(
            spot,
            turned,
            0.085,
            0.75 + 0.4 * (1 - way),
            awake * smoothstep(1, 0.8, way) * smoothstep(0, 0.1, way),
          );
        }
      }
    }

    /* 4. Arms: the light holds on to the whole network. What people said drifts in along them. */
    field.arms = ease(
      field.arms,
      (opening && !arrived ? smoothstep(0.3, 0.62, p) : 1) * (opening || kind === 'demo' ? 1 : 0),
      3.4,
    );
    if (field.arms > 0.01)
      world.arms.forEach(({ end, bow, seed }, i) => {
        A.copy(centre);
        D.copy(end).add(centre);
        B.set(centre.x + end.x * 0.26, centre.y + end.y * 0.2 + bow * 0.4, end.z * 0.08);
        C.set(centre.x + end.x * 0.68, centre.y + end.y * 0.62 - bow * 0.5, end.z * 0.56);
        strand(0.0095, 0, seed, 1.5, field.arms, 0);
        if (!opening || end.z > 0) return;
        const way = 1 - ((now * (0.05 + seed * 0.03) + seed * 7) % 1);
        along(way, spot);
        turned.setFromEuler(
          euler.set(0.5 * Math.sin(now * 0.6 + i), 0.8 * Math.sin(now * 0.4 + i * 2), 0.3 * Math.sin(i * 5)),
        );
        tablets.add(
          spot,
          turned,
          0.075,
          0.25 + 0.8 * (1 - way),
          field.arms * smoothstep(1, 0.86, way) * smoothstep(0.08, 0.2, way),
        );
      });

    /* 5. The drawing of how it is built: the core cut open, with the light inside one of its chambers. */
    const drawing = placeOf('freelens-cut')?.getBoundingClientRect();
    const shown = Boolean(drawing && drawing.bottom > -height * 0.2 && drawing.top < height);
    for (const mesh of [section.upper, section.lower, section.own, section.other]) mesh.visible = shown;
    if (drawing && shown) {
      const { step } = cut;
      const s = (drawing.width / 660) * unit;
      const at = (x: number, y: number, target: Vector3): Vector3 =>
        placeAt(drawing.left + (x / 660) * drawing.width, drawing.top + (y / 660) * drawing.height, target);
      const enter = calm ? 1 : easeOutCubic(clamp(1.12 - drawing.top / height));
      const leave = calm ? 0 : clamp(-drawing.top / height) ** 1.4;
      const apart = (1 - enter) * 0.9 + leave * 0.35;
      at(340, 330, spot);
      [section.upper, section.lower].forEach((mesh, i) => {
        const way = i ? -1 : 1;
        mesh.position.set(spot.x, spot.y + way * apart * WALL * s, -apart * 0.8);
        mesh.scale.setScalar(WALL * s);
        mesh.rotation.set(way * apart * -0.55, 0, i * Math.PI + (1 - enter) * 1.1 + leave * 0.5);
      });
      const fade = smoothstep(0, 0.45, enter) * (1 - smoothstep(0.55, 1, leave));
      field.checked = ease(field.checked, step === 1 ? 1 : 0, 5);
      const wall = section.wall.uniforms;
      const glow = field.power * taken.current;
      wall.uUnit!.value = WALL * s;
      wall.uFade!.value = fade;
      wall.uChecked!.value = field.checked;
      (wall.uMemory!.value as Vector4).set(
        centre.x,
        centre.y,
        -0.05,
        kind === 'section' ? glow * 0.62 : 0.05,
      );
      const mark = document.querySelector('[data-question]')?.getBoundingClientRect();
      if (mark) placeAt(mark.left + mark.width / 2, mark.top + mark.height / 2, goal);
      (wall.uQuestion!.value as Vector4).set(goal.x, goal.y, 0.16, 0.16);
      for (const [mesh, x, y, r, light] of [
        [section.own, 330, 250, 92, 0.35 + 0.65 * field.power],
        [section.other, 372, 432, 74, 0],
      ] as const) {
        at(x, y, mesh.position);
        mesh.scale.setScalar(r * s);
        mesh.material.uniforms.uLight!.value = light;
        mesh.material.uniforms.uFade!.value = fade;
      }
      /* Memories in their chambers. Five come out when they are asked for, and leave with the answer. */
      field.gather = ease(field.gather, step >= 3 ? 1 : 0, 3.6);
      field.carried = ease(field.carried, step >= 4 ? 1 : 0, 3);
      at(372, 330, A);
      around.setFromAxisAngle(UP, now * 0.16);
      world.grains.forEach((grain, i) => {
        const [x, y, r] = grain.own ? [330, 250, 92] : [372, 432, 74];
        at(x, y, B);
        out.copy(grain.at);
        if (grain.own) out.applyQuaternion(around);
        spot.copy(B).addScaledVector(out, r * s);
        let light = grain.own ? 0.2 : 0;
        let large = 1;
        if (grain.recalled) {
          const rank = [3, 7, 11, 16, 21].indexOf(i);
          light = step >= 2 ? 1 : 0.2;
          large = step >= 2 ? 1.35 : 1;
          C.copy(A).add(out.set(((rank % 3) - 1) * 15 * s, (rank - 2) * 8 * s, 0.1));
          D.copy(goal).add(out.set(-(26 + rank * 21) * s, (rank % 2 ? 10 : -10) * s, 0.1));
          spot.lerp(C.lerp(D, field.carried), easeInOutCubic(clamp(field.gather * 1.5 - rank * 0.1)));
        }
        turned.setFromEuler(
          euler.set(
            0.3 * Math.sin(now * 0.5 + i),
            0.7 * Math.sin(now * 0.3 + i * 1.7),
            0.2 * Math.sin(i * 3),
          ),
        );
        tablets.add(spot, turned, 8.5 * s * large, light, fade * (grain.own ? 1 : 0.8));
      });
    }

    /* 6. Rings around the light. In the workspace they turn whenever it searches, further down one becomes a gate. */
    const gate =
      kind === 'lessons' ? nearest.querySelector('[data-gate]')?.getBoundingClientRect() : undefined;
    field.rings = ease(field.rings, kind === 'demo' ? field.open : gate ? field.open : 0, 5);
    if (nucleus.act !== field.act) {
      field.act = nucleus.act;
      if (nucleus.act === 'recall') field.aim[0] += Math.PI;
      if (nucleus.act === 'reflect' || nucleus.act === 'retain') field.aim[1] -= Math.PI;
    }
    rings.forEach((ring, i) => {
      const turn = calm ? field.aim[i]! : field.turns[i]!.step(field.aim[i]!, dt);
      ring.visible = field.rings > 0.01 && (kind === 'demo' || (Boolean(gate) && i === 0));
      if (!ring.visible) return;
      if (gate) {
        placeAt(gate.left + gate.width / 2, gate.top + gate.height / 2, ring.position);
        ring.rotation.set(0.1 + Math.sin(now * 0.3) * 0.05, 0.98 + Math.sin(now * 0.23) * 0.06, 0);
        ring.scale.setScalar((gate.width / 2.8) * unit * easeOutCubic(field.rings));
        return;
      }
      ring.position.copy(centre);
      ring.scale.setScalar(size * lerp(0.8, 1, field.rings));
      if (i) ring.rotation.set(0.35 + turn, 0.95 + Math.sin(now * 0.21) * 0.14, 0.2);
      else ring.rotation.set(-0.98 + Math.sin(now * 0.27) * 0.12, 0.28 + turn, 0.12);
    });
    if (gate && field.rings > 0.05) {
      /* A small rule: one of three is worth keeping. The others are answered and let go. */
      const r = (gate.width / 2) * unit;
      placeAt(gate.left + gate.width / 2, gate.top + gate.height / 2, A);
      for (let i = 0; i < 9; i++) {
        const way = ((now * 0.075 + i / 9) % 1) * 2 - 1;
        const kept = i % 3 === 0;
        const off = kept ? 0 : Math.max(way + 0.34, 0);
        spot.set(
          A.x + way * r * 2.5 * (1 - off * 0.55),
          A.y + Math.sin(i * 2.6) * r * 0.24 * (kept ? 0.4 : 1) - off * off * r * 5.5,
          A.z + (kept ? -Math.max(way, 0) * 1.6 : off * 0.9),
        );
        const there =
          smoothstep(-1, -0.78, way) * (kept ? 1 - smoothstep(0.7, 1, way) : 1 - smoothstep(0.12, 0.5, off));
        turned.setFromEuler(
          euler.set(off * 2.4, -0.55 + 0.25 * Math.sin(now * 0.5 + i), 0.12 * Math.sin(i * 7) - off * 1.2),
        );
        tablets.add(
          spot,
          turned,
          0.21 * r,
          kept ? 0.2 + 0.95 * smoothstep(-0.1, 0.12, way) : 0.12,
          there * field.rings,
        );
      }
    }
    tablets.end();
    fibres.commit(strands);
    fibres.mesh.visible = strands > 0;

    /* 7. Light. */
    const { step } = cut;
    field.power = ease(
      field.power,
      kind === 'section' ? (step >= 2 ? 0.8 : 0.36) : kind === 'lessons' ? 0.7 : 1,
      4,
    );
    const shining = (opening && !arrived ? smoothstep(0.07, 0.4, p) : 1) * field.power;
    (u.uCentre!.value as Vector3).copy(centre);
    u.uSize!.value = size * (1 + field.stir * 0.1);
    u.uTime!.value = now;
    u.uOpen!.value = field.open;
    u.uStir!.value = field.stir;
    u.uAmount!.value =
      taken.current *
      (closed && p < 0.1 ? 1.5 : 1) *
      (kind === 'section' ? 0.55 : 1) *
      lerp(0.4, 1, field.power);
    heart.position.copy(centre);
    heart.scale.setScalar(size * lerp(2.4, 3.3, free));
    heart.material.uniforms.uAmount!.value = taken.current * field.power * (kind === 'section' ? 0.62 : 1);
    heart.material.uniforms.uStir!.value = field.stir;

    const look = MOODS[mood];
    field.amount = ease(field.amount, phase === 'departing' ? 0 : 1, phase === 'departing' ? 14 : 2.4);
    field.network = ease(field.network, look.network, 3);
    field.ambient = ease(field.ambient, look.ambient, 2);
    field.stores = ease(field.stores, look.stores, 2.4);
    look.far.forEach((value, i) => (field.far[i] = ease(field.far[i]!, value, 1.5)));

    air.uTime.value = now % 3600;
    air.uRise.value = calm ? 2 : window.scrollY * unit;
    air.uWide.value = (width / 2) * unit;
    air.uWindow.value.set(width, height);
    air.uHeart.value.copy(centre);
    air.uHeartLight.value = shining * (1.15 + field.stir * 0.9) * (kind === 'section' ? 0.5 : 1);
    air.uAmbient.value = field.ambient;
    air.uAmount.value = field.amount * field.network;
    let quiet = 0;
    for (const words of document.querySelectorAll('[data-quiet]')) {
      if (quiet >= CALM_PLACES) break;
      const rect = words.getBoundingClientRect();
      if (rect.width === 0 || rect.bottom < 0 || rect.top > height) continue;
      air.uCalm.value[quiet++]!.set(
        (rect.left + rect.right) / width - 1,
        1 - (rect.top + rect.bottom) / height,
        rect.width / width,
        rect.height / height,
      );
    }
    while (quiet < CALM_PLACES) air.uCalm.value[quiet++]!.set(0, 9, 0, 0);

    const escape = opening && !arrived ? smoothstep(0.06, 0.2, p) * (1 - smoothstep(0.42, 0.7, p)) : 0;
    room.uLamp.value.set(
      centre.x / HALF,
      centre.y / HALF,
      shining * (0.85 + field.stir * 0.5) * taken.current * (kind === 'section' ? 0.4 : 1),
      (escape * 1.1 + 0.16 * shining + field.stir * 0.35) * taken.current,
    );
    room.uFar.value.set(
      field.far[0]! * Math.min(width / height / 1.6, 1),
      field.far[1]!,
      field.far[2]!,
      field.far[3]!,
    );
    room.uStores.value.set(field.stores, air.uRise.value * 0.35);
    room.uNight.value = 0;
  });

  return (
    <>
      <Backdrop name="freelens" fragment={ROOM} uniforms={room} scale={0.5} />
      <primitive object={world.root} />
    </>
  );
}
