'use client';
import { useLayoutEffect, useRef, useEffect } from 'react';
import { Color, type Group, type InstancedMesh, Object3D } from 'three';
import { useAnchoredGroup, useStageFrame, useCompiled, getProgress, stageLoop, stage } from '@/stage/hooks';
import { stageState } from '@/stage/store';
import { city, level } from '@/features/coding/city';
export default function City() {
  const group = useRef<Group>(null),
    tower = useRef<InstancedMesh>(null);
  const days = city((s) => s.days);
  const selected = city((s) => s.selected);
  const ready = useCompiled(group, days);
  const last = useRef(-1);
  useEffect(() => {
    if (!days.length) return;
    stage.dissolve = () =>
      stageState().preview || stageState().motion === 'reduced'
        ? 0
        : Math.min(1, getProgress('buildings') * 3);
    return () => {
      stage.dissolve = null;
    };
  }, [days]);
  useAnchoredGroup('city', group, { fit: 'width' });
  useLayoutEffect(() => {
    last.current = -1;
    stageLoop.poke();
  }, [days, selected]);
  useStageFrame(() => {
    const root = group.current,
      mesh = tower.current;
    if (!root || !mesh) return;
    root.visible = ready.current && !!days.length && stageState().phase !== 'departing';
    if (!root.visible) return;
    mesh.rotation.y = city.getState().angle;
    const progress = stageState().motion === 'reduced' ? 1 : Math.min(1, getProgress('buildings') * 1.6);
    if (last.current === progress) return;
    last.current = progress;
    const max = Math.max(...days.map((d) => d.count));
    const obj = new Object3D(),
      color = new Color();
    const cols = Math.ceil(days.length / 7),
      unit = 1.58 / Math.max(cols, 14);
    days.forEach(({ count }, i) => {
      const strength = level(count, max),
        p = 1 - Math.pow(1 - Math.min(1, progress * (1.5 - (i / days.length) * 0.5)), 3);
      const h = 0.009 + 0.23 * strength * p;
      const x = (Math.floor(i / 7) - (cols - 1) / 2) * unit,
        z = ((i % 7) - 3) * unit * 1.55;
      obj.position.set(
        p * x + (1 - p) * (i % 2 ? 0.22 : -0.22),
        h / 2 - 0.09 + (1 - p) * (0.55 + Math.sin(i) * 0.33),
        z,
      );
      obj.scale.set(unit * 0.82, h, unit * 1.27);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
      color.setHSL(0.515, 0.68, count ? 0.19 + 0.37 * strength : 0.08);
      if (i === selected) color.set('#ffca78');
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.count = days.length;
  });
  return (
    <group ref={group} visible={false} rotation={[0.48, 0, 0]}>
      <ambientLight intensity={0.6} />
      <directionalLight position={[-3, 5, 2]} intensity={1.7} />
      <instancedMesh ref={tower} args={[undefined, undefined, 366]} frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial roughness={0.37} metalness={0.18} />
      </instancedMesh>
    </group>
  );
}
