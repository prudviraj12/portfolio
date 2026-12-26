'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import type { Group, Mesh, Object3D, Texture, WebGLRenderer } from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { ShapeId } from './metal/glsl/shapes';
import type { VolumeBaker } from './metal/VolumeBaker';
import { placeOf, readRect } from './runtime/anchors';
import { frameInfo } from './runtime/frame';
import { stageLoop } from './runtime/loop';
import { clearProgress, setProgress } from './runtime/progress';
import { stage } from './runtime/stage';

export { getProgress, setProgress } from './runtime/progress';
export { pointer } from './runtime/pointer';
export { stageLoop } from './runtime/loop';
export { stage } from './runtime/stage';
export { frameInfo } from './runtime/frame';
export { checkCovers } from './runtime/covers';
export { placeOf, readRect } from './runtime/anchors';

/** Run code on every rendered frame with a clamped time step. */
export function useStageFrame(callback: (frame: typeof frameInfo) => void): void {
  const latest = useRef(callback);
  useLayoutEffect(() => {
    latest.current = callback;
  });
  useFrame(() => latest.current(frameInfo));
}

/** Keep rendering continuously while `on` is true. Release it as soon as nothing moves by itself. */
export function useContinuous(reason: string, on = true): void {
  useEffect(() => {
    stageLoop.hold(reason, on);
    return () => stageLoop.hold(reason, false);
  }, [reason, on]);
}

const retained = new WeakSet<object>();

/** Hold on to compiled programs when the last material using them goes, so a second visit costs nothing. */
function retainPrograms(gl: WebGLRenderer, root: Object3D): void {
  root.traverse((node) => {
    const { material } = node as Mesh;
    if (!material) return;
    for (const item of Array.isArray(material) ? material : [material]) {
      const program = (gl.properties.get(item) as { currentProgram?: { usedTimes: number } }).currentProgram;
      if (!program || retained.has(program)) continue;
      retained.add(program);
      program.usedTimes++;
    }
  });
}

/**
 * Compile everything under `root` on the driver's own threads. The flag turns true when it can be drawn without
 * stalling the page, so keep the group invisible until then. `version` recompiles after materials change.
 */
export function useCompiled(
  root: RefObject<Object3D | null> | Object3D,
  version: unknown = 0,
): RefObject<boolean> {
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  const ready = useRef(false);
  useEffect(() => {
    const object = 'current' in root ? root.current : root;
    if (!object) return;
    let live = true;
    ready.current = false;
    const compiling = gl.compileAsync(object, camera, scene);
    retainPrograms(gl, object);
    compiling
      .then(() => {
        if (!live) return;
        ready.current = true;
        stageLoop.poke(1200);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [root, version, gl, camera, scene]);
  return ready;
}

/**
 * The distance volume of a form, for particles that start on its surface (see `SURFACE_GLSL`).
 * Null until it is on the GPU, and again for a moment when the quality level changes. Read it every frame
 * and keep the particles hidden while it is null.
 */
export function useForm(shape: ShapeId): RefObject<Texture | null> {
  const texture = useRef<Texture | null>(null);
  const asked = useRef<{ baker: VolumeBaker; shape: ShapeId } | null>(null);
  useFrame(() => {
    const baker = stage.director?.baker;
    /* Looking it up every frame also marks it as used, so it is never recycled while particles read it. */
    texture.current = baker?.peek(shape)?.texture ?? null;
    if (!baker || texture.current || (asked.current?.baker === baker && asked.current.shape === shape))
      return;
    asked.current = { baker, shape };
    baker
      .request(shape)
      .then(() => stageLoop.poke())
      .catch(() => {});
  });
  return texture;
}

/**
 * Pin a scene group to a `StageMarker` or `StageAnchor` of the page. The group's origin sits on the element's centre and one
 * unit equals half of the element's shorter side (or the given axis), at every breakpoint.
 */
export function useAnchoredGroup(
  placeId: string,
  group: RefObject<Group | null>,
  options: { fit?: 'min' | 'width' | 'height'; scale?: number } = {},
): void {
  const { fit = 'min', scale = 1 } = options;
  const size = useThree((state) => state.size);
  useFrame(() => {
    const element = placeOf(placeId);
    const node = group.current;
    if (!node || !element) return;
    const rect = readRect(element);
    const upp = frameInfo.unitsPerPixel;
    node.position.x = (rect.x - size.width / 2) * upp;
    node.position.y = -(rect.y - size.height / 2) * upp;
    const side =
      fit === 'width' ? rect.width : fit === 'height' ? rect.height : Math.min(rect.width, rect.height);
    node.scale.setScalar(Math.max((side / 2) * upp * scale, 1e-4));
  });
}

/**
 * Report how far a page region has been scrolled, 0 to 1, under a name that scenes can read.
 * Uses native scrolling; nothing is pinned or intercepted.
 */
export function useScrollProgress(
  name: string,
  element: RefObject<HTMLElement | null>,
  options: { start?: string; end?: string; onChange?: (value: number) => void } = {},
): void {
  const { start = 'top bottom', end = 'bottom top', onChange } = options;
  const listener = useRef(onChange);
  useLayoutEffect(() => {
    listener.current = onChange;
  });
  useEffect(() => {
    const node = element.current;
    if (!node) return;
    gsap.registerPlugin(ScrollTrigger);
    const trigger = ScrollTrigger.create({
      trigger: node,
      start,
      end,
      onUpdate: (self) => {
        setProgress(name, self.progress);
        listener.current?.(self.progress);
      },
      onRefresh: (self) => {
        setProgress(name, self.progress);
        listener.current?.(self.progress);
      },
    });
    return () => {
      trigger.kill();
      clearProgress(name);
    };
  }, [name, element, start, end]);
}
