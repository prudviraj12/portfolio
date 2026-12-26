'use client';

import { useEffect, useMemo } from 'react';
import { InstancedMesh, Matrix4, SphereGeometry, Vector3 } from 'three';
import { smoothstep, lerp } from '@/lib/math';
import { stage, getProgress, placeOf, readRect, useCompiled, useStageFrame } from '@/stage/hooks';
import { createChromeMaterial } from '@/stage/materials/chrome';
import { stageState } from '@/stage/store';

// Centres and radii of the satellites in the nodes SDF, before the metal's world transform.
const satellites = [
  [-0.7, 0.52, -0.18, 0.165],
  [0.14, 0.88, -0.1, 0.135],
  [0.8, 0.34, 0.12, 0.185],
  [-0.9, -0.18, 0.24, 0.13],
  [-0.4, -0.8, 0.14, 0.175],
  [0.62, -0.62, -0.2, 0.15],
] as const;
export default function SkillsScene() {
  const { mesh, matrix, position } = useMemo(() => {
    const mesh = new InstancedMesh(
      new SphereGeometry(1, 30, 24),
      createChromeMaterial({ tint: '#CAAFFF' }),
      satellites.length,
    );
    mesh.visible = false;
    mesh.frustumCulled = false;
    return { mesh, matrix: new Matrix4(), position: new Vector3() };
  }, []);
  const ready = useCompiled(mesh);
  useEffect(() => {
    const dissolve = () =>
      ready.current && !stageState().preview && placeOf('cluster-0') && stageState().motion === 'full'
        ? smoothstep(0.05, 0.72, getProgress('neural'))
        : 0;
    stage.dissolve = dissolve;
    return () => {
      if (stage.dissolve === dissolve) stage.dissolve = null;
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    };
  }, [mesh, ready]);
  useStageFrame(({ width, height, unitsPerPixel: unit }) => {
    const director = stage.director;
    const progress = getProgress('neural');
    const state = stageState();
    mesh.visible = Boolean(
      director &&
      ready.current &&
      !state.preview &&
      state.phase !== 'departing' &&
      state.motion === 'full' &&
      progress > 0.05,
    );
    if (!director || !mesh.visible) return;
    let count = 0;
    satellites.forEach(([x, y, z, r], i) => {
      const node = placeOf('cluster-' + i);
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
      mesh.setMatrixAt(count++, matrix);
    });
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}
