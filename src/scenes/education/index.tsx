'use client';

import { useEffect, useMemo } from 'react';
import {
  CanvasTexture,
  Euler,
  Group,
  LinearMipmapLinearFilter,
  Mesh,
  Quaternion,
  Vector2,
  Vector3,
  type Vector4,
} from 'three';
import { placeOnSheet } from '@/features/education/bend';
import { volume } from '@/features/education/volume';
import { clamp, damp, lerp, smoothstep, Spring } from '@/lib/math';
import { placeOf, pointer, readRect, stageLoop, useCompiled, useStageFrame } from '@/stage/hooks';
import { printPage } from '@/stage/print';
import { CAMERA } from '@/stage/runtime/frame';
import { stageState } from '@/stage/store';
import { useTakeover } from '@/stage/takeover';
import { createBinding, stampCover } from './binding';
import { createPaper, SHADES, type LeafMesh } from './paper';
import { Study } from './Study';

/** Most movable sheets: cover, end paper and chapters. */
const MOST = 14;

function build() {
  const root = new Group();
  const book = new Group();
  const binding = createBinding();
  const paper = createPaper();
  const leaves: LeafMesh[] = Array.from({ length: MOST }, () => paper.leaf());
  book.add(...binding.group, paper.left, paper.right, ...leaves, binding.under);
  root.add(book, binding.foot);
  root.visible = false;
  return { root, book, binding, paper, leaves };
}

/** Pictures of all pages, made from the elements of the document, one per frame. */
class Printer {
  private readonly pages = new Map<string, CanvasTexture>();
  private queue: string[] = [];
  private key = '';
  private still = 0;

  get(name: string): CanvasTexture | null {
    return this.pages.get(name) ?? null;
  }

  /** Returns true when every page has been printed in its present size. */
  step(size: string, chapters: number, dt: number): boolean {
    const key = `${size} ${volume.edition}`;
    if (key !== this.key) {
      /* Wait until the window has stopped changing its size. The old prints are good enough until then. */
      this.still = this.key.split(' ')[0] === '' ? 1 : 0;
      this.key = key;
      this.queue = [];
      for (let i = 0; i < chapters; i++) this.queue.push(`${i}-left`, `${i}-right`);
    }
    if (!this.queue.length) return true;
    stageLoop.poke();
    this.still += dt;
    if (this.still < 0.18 || document.fonts.status !== 'loaded') return false;
    this.print(this.queue.shift()!);
    return this.queue.length === 0;
  }

  private print(name: string): void {
    const element = document.querySelector<HTMLElement>(`[data-page="${name}"]`);
    this.pages.get(name)?.dispose();
    this.pages.delete(name);
    if (!element?.offsetWidth) return;
    const texture = new CanvasTexture(printPage(element, clamp(window.devicePixelRatio, 1, 2) * 1.25));
    texture.minFilter = LinearMipmapLinearFilter;
    texture.anisotropy = 8;
    this.pages.set(name, texture);
  }

  dispose(): void {
    for (const page of this.pages.values()) page.dispose();
    this.pages.clear();
    this.key = '';
  }
}

/** The metal book turns into cloth and paper. It stands on a desk until the visitor picks it up. */
export default function EducationScene() {
  const world = useMemo(() => build(), []);
  const printer = useMemo(() => new Printer(), []);
  const study = useMemo(
    () => ({ uNear: { value: 0 }, uEdge: { value: -0.5 }, uBook: { value: new Vector3(0, 0, 0.8) } }),
    [],
  );
  const motion = useMemo(
    () => ({
      near: new Spring(0, 6.2, 0.94),
      ajar: new Spring(0, 9, 0.7),
      tilt: new Vector2(),
      label: '',
      from: { at: new Vector3(), turn: new Quaternion() },
      to: { at: new Vector3(), turn: new Quaternion() },
      euler: new Euler(),
    }),
    [],
  );
  const ready = useCompiled(world.root);
  const amount = useTakeover({ ready, shape: 'book', wanted: () => !stageState().preview });

  useEffect(
    () => () => {
      document.querySelector('[data-book]')?.removeAttribute('data-printed');
      printer.dispose();
      world.binding.dispose();
      for (const geometry of world.paper.geometries) geometry.dispose();
      world.root.traverse((node) => {
        if (node instanceof Mesh && node.material.name.startsWith('book-')) node.material.dispose();
      });
    },
    [world, printer],
  );

  useStageFrame(({ dt, width, height, unitsPerPixel: unit }) => {
    const { root, book, binding, paper, leaves } = world;
    const { leaves: state } = volume;
    const { motion: wanted, phase } = stageState();
    const calm = wanted === 'reduced';
    const place = placeOf('education');
    const page = document.querySelector<HTMLElement>('[data-page="0-right"]');
    const desk = document.querySelector<HTMLElement>('[data-book]');
    if (!place || !page || !desk) return;

    /* 1. The pages of the document say how large the open book is and where its spine stands. */
    const box = page.getBoundingClientRect();
    const tall = Math.max(box.height, 1);
    const wide = box.width / tall;
    const single = width < 768;
    state.width = wide;
    state.enough = single ? 0.32 : 0.5;
    const middle = box.top + tall / 2;
    state.eye = {
      x: (width / 2 - box.left) / tall,
      y: (middle - height / 2) / tall,
      distance: CAMERA.distance / (tall * unit),
    };
    binding.fit(wide);
    paper.width.value = wide;
    const label = `${volume.title}|${volume.years}`;
    if (label !== motion.label && volume.title) {
      motion.label = label;
      binding.foil.value?.dispose();
      binding.foil.value = stampCover(volume.title, volume.years);
    }

    /* 2. Move on. Everything can change its mind at any moment. */
    if (!calm) state.step(dt);
    const open = state.turned > 0;
    const { near, ajar } = motion;
    if (calm) near.snap(open ? 1 : 0);
    else near.step(open ? 1 : 0, dt);
    ajar.step(!calm && volume.touched && !open ? 0.36 : 0, dt);
    const settling =
      Math.abs(near.value - (open ? 1 : 0)) > 0.0006 ||
      Math.abs(near.velocity) > 0.002 ||
      Math.abs(ajar.velocity) > 0.002;
    if (state.busy || settling) stageLoop.poke();
    const n = clamp(near.value);
    study.uNear.value = smoothstep(0, 1, n);
    study.uEdge.value = lerp(-0.5, 1.6, smoothstep(0, 1, n));
    study.uBook.value.set(
      ((box.left + (single ? box.width / 2 : 0)) * 2 - width) / height,
      1 - (2 * middle) / height,
      tall / height,
    );

    root.visible = amount.current > 0 && phase !== 'departing';
    const printed = printer.step(`${Math.round(box.width)}x${Math.round(tall)}`, state.count - 2, dt);
    if (root.visible && printed && binding.foil.value) desk.dataset.printed = '';
    else delete desk.dataset.printed;
    if (!root.visible) return;

    /* 3. From its place on the desk to the reader. */
    const follows = !calm && pointer.fine && pointer.clientX >= 0;
    motion.tilt.x = damp(motion.tilt.x, follows ? pointer.x : 0, 5, dt);
    motion.tilt.y = damp(motion.tilt.y, follows ? pointer.y : 0, 5, dt);
    if (Math.abs(motion.tilt.x - (follows ? pointer.x : 0)) > 0.002) stageLoop.poke();
    const lid = Math.max(state.angle(0), open ? 0 : ajar.value);
    const share = lid / Math.PI;
    const rect = readRect(place);
    const size = Math.min(rect.height * 0.8, (rect.width * 0.82) / wide) * unit;
    const { from, to, euler } = motion;
    from.turn.setFromEuler(euler.set(0.1 - motion.tilt.y * 0.04, 0.52 + motion.tilt.x * 0.16, 0, 'YXZ'));
    /* The closed book is as wide as one page, so its middle is not its spine. */
    from.at
      .set(-wide / 2, 0, -0.02)
      .multiplyScalar(size)
      .applyQuaternion(from.turn);
    from.at.x += (rect.x - width / 2) * unit;
    from.at.y += (height / 2 - rect.y) * unit;
    to.turn.setFromEuler(euler.set(-motion.tilt.y * 0.035, motion.tilt.x * 0.05, 0, 'YXZ'));
    to.at.set((box.left - width / 2) * unit, (height / 2 - middle) * unit, 0);
    const eased = n;
    book.position.lerpVectors(from.at, to.at, eased);
    book.position.z -= Math.sin(Math.PI * n) * 0.35;
    book.quaternion.slerpQuaternions(from.turn, to.turn, eased);
    book.scale.setScalar(lerp(size, tall * unit, eased) * lerp(0.94, 1, amount.current));

    /* 4. The boards, and the sheets between them. */
    const edge = binding.turn(lid);
    let turned = 0;
    for (let i = 2; i < state.count; i++) turned += state.share(i);
    turned /= Math.max(state.count - 2, 1);
    const { right, left } = binding.levels(turned);
    (paper.right.material.uniforms.uFill!.value as Vector2).set(-0.044, right);
    (paper.left.material.uniforms.uFill!.value as Vector2).set(-0.044, left);
    /* Below the end paper, so nobody sees it come. */
    paper.left.visible = state.share(1) === 1;

    const { uShade, uShadeOn } = paper.shades;
    let shades = 0;
    const cast = (x0: number, z0: number, x1: number, z1: number, strength: number): void => {
      if (shades >= SHADES || strength < 0.01) return;
      uShade.value[shades]!.set(x0, z0, x1, z1);
      uShadeOn.value[shades++] = strength;
    };
    if (lid > 0.02 && share < 0.98) cast(edge.x, edge.z, edge.x, edge.z, smoothstep(0, 0.08, 1 - share));
    leaves.forEach((mesh, i) => {
      const { uniforms } = mesh.material;
      if (i === 0 || i >= state.count) return void (mesh.visible = false);
      const u = state.share(i);
      const bend = state.bend(i);
      const lying = (u === 0 && bend.b < 0.004) || (u === 1 && bend.b > Math.PI - 0.004);
      /* Of all sheets that lie still, only the upper one on each side can be seen. */
      const hidden =
        lying &&
        (u === 0
          ? i > 1 && state.share(i - 1) === 0 && state.bend(i - 1).b < 0.004
          : state.share(i + 1) === 1);
      mesh.visible = !hidden && lid > 0.01;
      if (!mesh.visible) return;
      (uniforms.uBend!.value as Vector4).set(bend.a, bend.b, bend.m, bend.s);
      (uniforms.uLevel!.value as Vector4).set(right, left, u, lying ? 0 : 0.0016);
      uniforms.uUnder!.value = lying ? 1 : 0;
      uniforms.uEnd!.value = i === 1 ? 1 : 0;
      const front = printer.get(`${i - 2}-right`);
      const back = printer.get(`${i - 1}-left`);
      uniforms.uFront!.value = front;
      uniforms.uBack!.value = back;
      (uniforms.uInk!.value as Vector2).set(front ? 1 : 0, back ? 1 : 0);
      if (!lying) {
        const foot = placeOnSheet(bend, wide, wide, -0.5);
        const head = placeOnSheet(bend, wide, wide, 0.5);
        cast(foot[0], foot[2], head[0], head[2], clamp(Math.max(foot[2], head[2]) * 14));
      }
    });
    for (let i = shades; i < SHADES; i++) uShadeOn.value[i] = 0;

    /* 5. Shadows on the desk. */
    const half = lerp(wide / 2, wide + 0.05, share);
    const { under, foot } = binding;
    under.position.set(lerp(wide / 2, 0, share) + 0.05, -0.05, -0.09);
    (under.material.uniforms.uBox!.value as Vector4).set(half, 0.5, 0.16, 0.8 * smoothstep(0.45, 1, n));
    under.visible = n > 0.45;
    foot.visible = n < 0.6;
    foot.scale.setScalar(size);
    foot.rotation.set(-Math.PI / 2, 0, from.turn.y * 2, 'YXZ');
    foot.position.set((rect.x - width / 2) * unit, (height / 2 - rect.y) * unit - size * 0.515, -0.02);
    (foot.material.uniforms.uBox!.value as Vector4).set(
      wide / 2,
      0.05,
      0.17,
      0.92 * (1 - smoothstep(0, 0.6, n)),
    );
  });

  return (
    <>
      <Study uniforms={study} />
      <primitive object={world.root} dispose={null} />
    </>
  );
}
