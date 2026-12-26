'use client';
import { useLoader } from '@react-three/fiber';
import { type Group, TextureLoader, Vector3 } from 'three';
import { useRef } from 'react';
import { useAnchoredGroup, useCompiled, useStageFrame } from '@/stage/hooks';
import { useTakeover } from '@/stage/takeover';
import { useStage } from '@/stage/store';
import { useEarth } from '@/features/contact/earth';
import { Sky } from './Sky';
const radians = Math.PI / 180;
const hyderabad = new Vector3().setFromSphericalCoords(
  0.902,
  (90 - 17.385) * radians,
  (78.487 + 90) * radians,
);
export default function Earth() {
  const texture = useLoader(TextureLoader, '/media/earth.png');
  const group = useRef<Group>(null);
  const planet = useRef<Group>(null);
  const ready = useCompiled(group);
  const preview = useStage((s) => s.preview);
  const active = useTakeover({ shape: 'globe', ready, wanted: () => !preview && useEarth.getState().open });
  useAnchoredGroup('contact', group);
  useStageFrame(() => {
    if (!group.current || !planet.current) return;
    group.current.visible = active.current > 0;
    planet.current.rotation.y = -(78.487 + 90) * radians + useEarth.getState().angle;
  });
  return (
    <>
      <Sky />
      <group ref={group} visible={false}>
        <hemisphereLight args={['#e2efff', '#493321', 0.72]} />
        <directionalLight position={[-3, 4, 2]} intensity={3.4} />
        <directionalLight position={[4, -1, -2]} color="#ffac47" intensity={5} />
        <group ref={planet} rotation={[0.17, 0, -0.16]}>
          <mesh>
            <sphereGeometry args={[0.86, 192, 128]} />
            <meshStandardMaterial
              color="#36414b"
              metalness={0.38}
              roughness={0.42}
              displacementMap={texture}
              displacementScale={0.016}
              bumpMap={texture}
              bumpScale={3}
              emissive="#786348"
              emissiveMap={texture}
              emissiveIntensity={0.9}
            />
          </mesh>
          <mesh position={hyderabad}>
            <sphereGeometry args={[0.016, 16, 12]} />
            <meshBasicMaterial color="#fff7ca" />
          </mesh>
          {[0.038, 0.07, 0.11].map((r) => (
            <mesh key={r} position={hyderabad}>
              <sphereGeometry args={[r, 24, 16]} />
              <meshBasicMaterial color="#ffa128" transparent opacity={0.012 / r} depthWrite={false} />
            </mesh>
          ))}
        </group>
      </group>
    </>
  );
}
