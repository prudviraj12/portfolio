'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Euler, type Matrix4, Quaternion, Vector3, type Vector4 } from 'three';
import { ARRIVED } from '@/features/projects/gallery-organizer/journey';
import { SAMPLE_PHOTOS } from '@/features/projects/gallery-organizer/photos';
import { clamp, damp, lerp, smoothstep } from '@/lib/math';
import {
  getProgress,
  placeOf,
  pointer,
  readRect,
  stageLoop,
  useCompiled,
  useStageFrame,
} from '@/stage/hooks';
import { CAMERA } from '@/stage/runtime/frame';
import { stageState } from '@/stage/store';
import { flowOf, PIECES, place, pose, SPOTS, type Flow, type Spot, type Spots } from './formations';
import type { Light } from './light';
import { createPieces, fillPhotos, FROSTED, STRIDE } from './pieces';

/** A sheet of glass in the room. `frost` is what it does to photographs behind it, `veil` how solid it is itself. */
interface Pane {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  radius: number;
  roll: number;
  yaw: number;
  veil: number;
  frost: number;
}
const PANES = 8;
const pane = (): Pane => ({
  x: 0,
  y: 0,
  z: 0,
  width: 1,
  height: 1,
  radius: 20,
  roll: 0,
  yaw: 0,
  veil: 0,
  frost: 0,
});

function hang(
  out: Pane,
  spot: Spot,
  z: number,
  width: number,
  height: number,
  yaw: number,
  roll: number,
): void {
  out.x = spot.x;
  out.y = spot.y;
  out.z = z;
  out.width = width;
  out.height = height;
  out.yaw = yaw;
  out.roll = roll;
  out.radius = 26;
}

/** Glass that carries the comparison and the two paragraphs, and larger sheets between the photographs. */
function furnish(panes: Pane[], s: Spots, flow: Flow, p: number, calm: boolean, window: Spot): void {
  const [roll, first, second, right, left, trayLeft, trayRight, back] = panes as [
    Pane,
    Pane,
    Pane,
    Pane,
    Pane,
    Pane,
    Pane,
    Pane,
  ];
  /* The glass of the phone is as large as the window when the visitor arrives, and comes to rest a little smaller. */
  const settle = calm ? 1 : smoothstep(ARRIVED, ARRIVED + 0.1, p);
  const near = calm ? 1 : smoothstep(ARRIVED - 0.06, ARRIVED + 0.03, p);
  hang(
    roll,
    s.glass,
    0,
    lerp(window.width * 1.1, s.glass.width, settle),
    lerp(window.height * 1.1, s.glass.height, settle),
    0,
    0,
  );
  roll.veil = 0.6 * near;
  roll.frost = 0.94 * near;

  hang(first, s['said-0'], 0, s['said-0'].width, s['said-0'].height, 0, 0);
  hang(second, s['said-1'], 0, s['said-1'].width, s['said-1'].height, 0, 0);
  first.veil = second.veil = 0.74;
  first.frost = second.frost = 1;

  hang(right, s.notes, -1.5, s.notes.width * 0.56, s.notes.height * 1.2, -0.3, 0.09);
  right.x += s.notes.width * 0.18;
  right.y += s.notes.height * 0.1;
  hang(left, s.memories, -1.5, s.memories.width * 0.5, s.memories.height * 1.15, 0.3, 0.09);
  left.x -= s.memories.width * 0.2;
  left.y -= s.memories.height * 0.08;
  right.veil = left.veil = 0.3;
  right.frost = left.frost = 0.5;

  for (const [sheet, side] of [
    [trayLeft, -1],
    [trayRight, 1],
  ] as const) {
    hang(sheet, s.table, -2.5, s.table.width * 0.2, s.table.height * 1.12, side * -0.34, 0.05);
    sheet.x += side * s.table.width * 0.4;
    sheet.y -= s.table.height * 0.12;
    sheet.veil = 0.3 * smoothstep(0.2, 1, flow.recede) * Number(window.width > window.height);
    sheet.frost = 0.5 * sheet.veil;
  }

  hang(back, s.wall, -1.1, s.wall.width * 1.08, s.wall.height * 1.1, 0, 0);
  back.veil = 0.42 * smoothstep(0.1, 0.8, flow.hang) * (1 - smoothstep(0, 0.8, flow.leave));
  back.frost = 0;
}

const euler = new Euler(0, 0, 0, 'YXZ');
const turn = new Quaternion();
const at = new Vector3();
const one = new Vector3(1, 1, 1);
const rects = {} as Spots;
const RATIOS = SAMPLE_PHOTOS.map((photo) => photo.width / photo.height);

/** The photographs and the glass. One draw call, placed anew in every frame from where the page's empty places are. */
export function Room({ light }: { light: Light }) {
  const gl = useThree((state) => state.gl);
  const kit = useMemo(() => {
    const count = PIECES.length + PANES;
    return {
      pieces: createPieces(count, light),
      poses: PIECES.map(pose),
      panes: Array.from({ length: PANES }, pane),
      order: Array.from({ length: count }, (_, i) => i),
      depth: new Float32Array(count),
    };
  }, [light]);
  const compiled = useCompiled(kit.pieces.mesh);
  const loaded = useRef(false);
  const shown = useRef(0);
  const reply = useRef({ warm: 0, cool: 0, x: 0, y: 0 });

  useEffect(() => {
    let live = true;
    const { pieces } = kit;
    void fillPhotos(pieces.photos, () => live)
      .then((done) => {
        if (!done || !live) return;
        gl.initTexture(pieces.photos);
        /* The graphics card has its own copy now. */
        pieces.photos.image.data = null;
        loaded.current = true;
        stageLoop.poke();
      })
      .catch(() => {});
    return () => {
      live = false;
      stageLoop.hold('gallery-room', false);
      pieces.dispose();
    };
  }, [kit, gl]);

  useStageFrame(({ time, dt, width, height, unitsPerPixel: unit }) => {
    const { pieces, poses, panes, order, depth } = kit;
    const { mesh, data, buffer } = pieces;
    const { motion, phase } = stageState();
    const calm = motion === 'reduced';
    const p = getProgress('gallery-opening');

    let complete = true;
    for (const name of SPOTS) {
      const element = placeOf(`gallery-${name}`);
      if (element) rects[name] = readRect(element);
      else complete = false;
    }
    mesh.visible = compiled.current && loaded.current && complete;
    light.uInside.value = calm ? smoothstep(0.15, 0.85, p) : Number(p >= ARRIVED);
    if (!mesh.visible) {
      stageLoop.hold('gallery-room', false);
      return;
    }
    shown.current = calm ? 1 : damp(shown.current, 1, 4, dt);

    const wide = width > height;
    const flow = flowOf(
      rects,
      height,
      calm ? smoothstep(0.3, 0.9, p) : smoothstep(0.46, ARRIVED, p),
      getProgress('gallery-parted'),
    );
    const window: Spot = { x: width / 2, y: height / 2, width, height };
    furnish(panes, rects, flow, p, calm, window);

    /* Light follows the story: warm and cool part with the photographs, answer the simulation and close the archive. */
    const answer = reply.current;
    answer.warm = damp(answer.warm, getProgress('gallery-kept'), calm ? 60 : 5, dt);
    answer.cool = damp(answer.cool, getProgress('gallery-archived'), calm ? 60 : 5, dt);
    const during = flow.recede * (1 - flow.stack);
    const pair = lerp(0.3, 0.85, Math.max(flow.part, flow.parted * 0.8));
    light.uWarm.value =
      lerp(pair, lerp(0.55, 1.35, answer.warm), during) * (1 - 0.8 * flow.stack) + 0.9 * flow.hang;
    light.uCool.value =
      lerp(pair, lerp(0.55, 1.35, answer.cool), during) * (1 - 0.65 * flow.hang) + 0.15 * flow.stack;
    light.uSeal.value = smoothstep(0.2, 1, flow.close) * (1 - flow.leave);
    light.uSealAt.value.set(((rects.archive.x - width / 2) / height) * 2, 1 - (rects.archive.y / height) * 2);
    light.uLate.value = smoothstep(0, 1, flow.leave);

    const follows = !calm && pointer.fine && pointer.clientX >= 0;
    answer.x = damp(answer.x, follows ? pointer.clientX : width / 2, 7, dt);
    answer.y = damp(answer.y, follows ? pointer.clientY : height * 0.5, 7, dt);

    let moving = 0;
    PIECES.forEach((piece, i) => {
      const it = poses[i]!;
      place(it, piece, rects, flow, wide, calm);
      if (it.alpha <= 0) return;
      /* What is far away passes more slowly. */
      it.y = height / 2 + (it.y - height / 2) * clamp(1 + it.z * 0.036, 0.7, 1.06);
      if (calm) return;
      const drift = it.drift * (1 + it.z * 0.05);
      it.x += Math.sin(time * 0.23 + piece.seed * 1.9) * 9 * drift;
      it.y += Math.sin(time * 0.31 + piece.seed * 1.3) * 11 * drift;
      it.roll += Math.sin(time * 0.19 + piece.seed) * 0.03 * it.drift;
      it.yaw += Math.sin(time * 0.27 + piece.seed * 2.3) * 0.09 * it.drift;
      if (it.y > -it.long && it.y < height + it.long) moving = Math.max(moving, it.drift * it.alpha);
      /* They turn towards the pointer and come a little closer. */
      if (it.z < -3) return;
      const dx = (answer.x - it.x) / it.long;
      const dy = (answer.y - it.y) / it.long;
      const close = Math.exp(-(dx * dx + dy * dy) * 0.8);
      it.z += close * 0.22;
      it.yaw += clamp(dx, -1, 1) * close * 0.34;
      it.pitch -= clamp(dy, -1, 1) * close * 0.3;
    });
    stageLoop.hold('gallery-room', !calm && phase === 'idle' && moving > 0.05);

    const world = (x: number, y: number, z: number): number => {
      const away = (CAMERA.distance - z) / CAMERA.distance;
      at.set((x - width / 2) * unit * away, (height / 2 - y) * unit * away, z);
      return unit * away;
    };

    const uniforms = pieces.mesh.material.uniforms;
    uniforms.uAspect!.value = width / height;
    const frost = uniforms.uFrost!.value as Matrix4[];
    const frostShape = uniforms.uFrostShape!.value as Vector4[];
    let slots = 0;
    for (const it of panes) {
      if (it.frost <= 0.01 || slots >= FROSTED) continue;
      if (it.y + it.height * 0.7 < 0 || it.y - it.height * 0.7 > height) continue;
      const scale = world(it.x, it.y, it.z);
      turn.setFromEuler(euler.set(0, it.yaw, it.roll));
      frost[slots]!.compose(at, turn, one).invert();
      frostShape[slots]!.set(it.width * scale, it.height * scale, it.radius * scale, it.frost);
      slots++;
    }
    for (; slots < FROSTED; slots++) frostShape[slots]!.set(0, 0, 0, 0);

    for (let i = 0; i < order.length; i++) {
      order[i] = i;
      depth[i] = i < PIECES.length ? poses[i]!.z : panes[i - PIECES.length]!.z;
    }
    order.sort((a, b) => depth[a]! - depth[b]!);

    let row = 0;
    for (const i of order) {
      const o = row++ * STRIDE;
      if (i >= PIECES.length) {
        const it = panes[i - PIECES.length]!;
        const scale = world(it.x, it.y, it.z);
        turn.setFromEuler(euler.set(0, it.yaw, it.roll));
        at.toArray(data, o);
        data[o + 3] = it.veil > 0.004 ? shown.current : 0;
        turn.toArray(data, o + 4);
        data[o + 8] = it.width * scale;
        data[o + 9] = it.height * scale;
        data[o + 10] = 0;
        data[o + 11] = it.radius * scale;
        data[o + 12] = -1;
        data[o + 13] = data[o + 14] = 0;
        data[o + 15] = it.veil;
        continue;
      }
      const it = poses[i]!;
      const piece = PIECES[i]!;
      const scale = world(it.x, it.y, it.z);
      const long = it.long * scale;
      turn.setFromEuler(euler.set(it.pitch, it.yaw, it.roll));
      at.toArray(data, o);
      data[o + 3] = it.alpha * shown.current;
      turn.toArray(data, o + 4);
      data[o + 8] = it.aspect > 1 ? long : long * it.aspect;
      data[o + 9] = it.aspect > 1 ? long / it.aspect : long;
      data[o + 10] = it.rim * long;
      data[o + 11] = 0.035 * long;
      data[o + 12] = piece.photo;
      data[o + 13] = it.blur;
      data[o + 14] = smoothstep(-0.8, -7.5, it.z) * 0.78;
      data[o + 15] = it.seal;
      const { crop } = piece;
      data[o + 16] = crop[0];
      data[o + 17] = 1 - crop[1];
      data[o + 18] = crop[2];
      data[o + 19] = RATIOS[piece.photo]!;
    }
    buffer.needsUpdate = true;
  });

  return <primitive object={kit.pieces.mesh} dispose={null} />;
}
