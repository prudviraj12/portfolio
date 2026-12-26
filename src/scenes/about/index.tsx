'use client';

import { useEffect, useMemo, useRef } from 'react';
import { BufferGeometry, Float32BufferAttribute, IcosahedronGeometry, Vector3, type Group } from 'three';
import { placeOf, useAnchoredGroup, useCompiled, useStageFrame } from '@/stage/hooks';
import { stageState } from '@/stage/store';

/** Truncate every icosahedron edge at a third, then inflate the resulting 32 panels. */
function football() {
  const poly = new IcosahedronGeometry(1);
  const positions = poly.getAttribute('position');
  const vertices: number[] = [],
    colours: number[] = [];
  function patch(a: Vector3, b: Vector3, c: Vector3, tone: number, depth: number) {
    if (depth === 0) {
      for (const v of [a, b, c]) {
        const brightness = tone * (0.16 + 0.84 * Math.max(0, v.dot(new Vector3(-0.53, 0.66, 0.53))));
        vertices.push(...v.toArray());
        colours.push(brightness, brightness, brightness);
      }
      return;
    }
    const midpoint = (v: Vector3, w: Vector3) => v.clone().add(w).normalize();
    const ab = midpoint(a, b),
      bc = midpoint(b, c),
      ca = midpoint(c, a);
    patch(a, ab, ca, tone, depth - 1);
    patch(ab, b, bc, tone, depth - 1);
    patch(ca, bc, c, tone, depth - 1);
    patch(ab, bc, ca, tone, depth - 1);
  }
  for (let i = 0; i < positions.count; i += 3) {
    const tri = [0, 1, 2].map((j) => new Vector3().fromBufferAttribute(positions, i + j));
    const middle = tri[0]!.clone().add(tri[1]!).add(tri[2]!).normalize();
    for (let k = 0; k < 3; k++) {
      const a = tri[k]!,
        b = tri[(k + 1) % 3]!,
        c = tri[(k + 2) % 3]!;
      const right = a
        .clone()
        .lerp(b, 1 / 3)
        .normalize();
      const left = a
        .clone()
        .lerp(c, 1 / 3)
        .normalize();
      const next = b
        .clone()
        .lerp(a, 1 / 3)
        .normalize();
      const inset = (v: Vector3, p: Vector3) => v.clone().lerp(p, 0.019).normalize();
      patch(a, inset(right, a), inset(left, a), 0.034, 3);
      patch(middle, inset(left, middle), inset(right, middle), 1.2, 3);
      patch(middle, inset(right, middle), inset(next, middle), 1.2, 3);
    }
  }
  poly.dispose();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}

export default function AboutScene() {
  const group = useRef<Group>(null);
  const panels = useMemo(() => football(), []);
  const ready = useCompiled(group);
  useAnchoredGroup('football', group);
  useEffect(
    () => () => {
      panels.dispose();
      placeOf('football')?.removeAttribute('data-drawn');
    },
    [panels],
  );
  useStageFrame(() => {
    const marker = placeOf('football');
    const ball = group.current;
    if (!ball) return;
    ball.visible = ready.current && !!marker && stageState().phase !== 'departing';
    if (!marker || !ball.visible) return;
    if (!marker.dataset.drawn) marker.dataset.drawn = 'true';
    const offset =
      marker.getBoundingClientRect().left - (marker.parentElement?.getBoundingClientRect().left ?? 0);
    ball.rotation.z = -0.14 - offset / Math.max(marker.clientWidth / 2, 1);
  });
  return (
    <group ref={group} visible={false}>
      <mesh geometry={panels}>
        <meshBasicMaterial vertexColors />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.989, 48, 32]} />
        <meshBasicMaterial color="#292929" />
      </mesh>
    </group>
  );
}
