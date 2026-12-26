'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { InstancedMesh, Matrix4, SphereGeometry, Vector3, type Vector2, type Vector4 } from 'three';
import { damp, lerp, smoothstep } from '@/lib/math';
import { getProgress, placeOf, readRect, stage, stageLoop, useCompiled, useStageFrame } from '@/stage/hooks';
import { createChromeMaterial } from '@/stage/materials/chrome';
import { stageState } from '@/stage/store';
import { BODIES, createMembranes } from './membranes';
import { Tissue } from './Tissue';

/** Centres and radii of the outer balls of the metal form, before it is moved and turned. */
const SATELLITES = [
  [-0.7, 0.52, -0.18, 0.165],
  [0.14, 0.88, -0.1, 0.135],
  [0.8, 0.34, 0.12, 0.185],
  [-0.9, -0.18, 0.24, 0.13],
  [-0.4, -0.8, 0.14, 0.175],
  [0.62, -0.62, -0.2, 0.15],
] as const;

/** The sculpture lets go of its six balls. Each one lands on a cluster and a soft body grows around it. */
export default function SkillsScene() {
  const world = useMemo(() => {
    const balls = new InstancedMesh(
      new SphereGeometry(1, 30, 24),
      createChromeMaterial({ tint: '#CAAFFF' }),
      SATELLITES.length,
    );
    balls.visible = false;
    balls.frustumCulled = false;
    balls.renderOrder = 4;
    const skins = createMembranes();
    skins.visible = false;
    return { balls, skins, matrix: new Matrix4(), position: new Vector3() };
  }, []);
  const canvas = useThree((state) => state.gl.domElement);
  const ballsReady = useCompiled(world.balls);
  const skinsReady = useCompiled(world.skins);

  useEffect(() => {
    const dissolve = (): number =>
      ballsReady.current && !stageState().preview && placeOf('cluster-0') && stageState().motion === 'full'
        ? smoothstep(0.05, 0.72, getProgress('neural'))
        : 0;
    stage.dissolve = dissolve;
    return () => {
      if (stage.dissolve === dissolve) stage.dissolve = null;
      stageLoop.hold('skins', false);
      for (const mesh of [world.balls, world.skins]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      world.balls.dispose();
    };
  }, [world, ballsReady]);

  useStageFrame(({ time, dt, width, height, unitsPerPixel: unit }) => {
    const { balls, skins, matrix, position } = world;
    const { director } = stage;
    const { phase, preview, motion } = stageState();
    const calm = motion === 'reduced';
    const progress = calm ? 1 : getProgress('neural');

    /* 1. The bodies. */
    const clusters = document.querySelectorAll<HTMLElement>('[data-cluster]');
    const u = skins.material.uniforms;
    const wanted =
      skinsReady.current && !preview && phase !== 'departing' && clusters.length && progress > 0.2 ? 1 : 0;
    u.uShown!.value = damp(u.uShown!.value as number, wanted, phase === 'departing' ? 18 : 5, dt);
    skins.visible = (u.uShown!.value as number) > 0.004;
    const first = clusters[0]?.parentElement?.getBoundingClientRect();
    const near = Boolean(first && first.top < height && first.bottom > 0);
    stageLoop.hold('skins', skins.visible && near && !calm);
    if (skins.visible) {
      (u.uWindow!.value as Vector2).set(width, height);
      u.uRatio!.value = canvas.width / Math.max(width, 1);
      u.uTime!.value = calm ? 0 : time;
      for (let i = 0; i < BODIES; i++) {
        const state = (u.uState!.value as Vector4[])[i]!;
        const cluster = clusters[i];
        const grown = cluster ? smoothstep(0.34 + i * 0.05, 0.68 + i * 0.05, progress) : 0;
        state.x = damp(state.x, cluster?.dataset.cluster === 'lit' ? 1 : 0, 6, dt);
        state.y = grown;
        if (!cluster) continue;
        const box = cluster.getBoundingClientRect();
        (u.uBody!.value as Vector4[])[i]!.set(
          box.left + box.width / 2,
          box.top + box.height / 2,
          box.width / 2,
          box.height / 2,
        );
      }
    }

    /* 2. The balls on their way. */
    balls.visible = Boolean(
      director && ballsReady.current && !preview && phase !== 'departing' && !calm && progress > 0.05,
    );
    if (!director || !balls.visible) return;
    let count = 0;
    SATELLITES.forEach(([x, y, z, r], i) => {
      const node = placeOf(`cluster-${i}`);
      if (!node) return;
      const rect = readRect(node);
      const t = smoothstep(0.05 + i * 0.03, 0.76 + i * 0.046, progress);
      position.set(x, y, z).applyMatrix4(director.metal.matrixWorld);
      const radius = lerp(r * director.metal.scale.x, 11 * unit, t);
      matrix
        .makeScale(radius, radius, radius)
        .setPosition(
          lerp(position.x, (rect.x - width / 2) * unit, t),
          lerp(position.y, (height / 2 - rect.y) * unit, t),
          lerp(position.z, 0, t) + Math.sin(t * Math.PI) * 0.6,
        );
      balls.setMatrixAt(count++, matrix);
    });
    balls.count = count;
    balls.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <Tissue />
      <primitive object={world.skins} />
      <primitive object={world.balls} />
    </>
  );
}
