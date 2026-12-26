import { useOpening } from '@/features/projects/shared/useOpening';
import { DoubleSide } from 'three';

export default function MemoryShell() {
  const root = useOpening('freelens-ai', (group, t, time) => {
    group.children.forEach((node, i) => {
      const side = i % 2 ? -1 : 1;
      node.position.x = side * t * t * (1.15 + i * 0.04);
      node.rotation.y = side * (0.13 * Math.sin(time * 0.6) + t * 0.8);
      node.rotation.x = 0.08 * time + i * 0.45;
      node.scale.setScalar(0.94 + i * 0.032 + t * 0.24);
    });
  });
  return (
    <group ref={root} visible={false}>
      {Array.from({ length: 8 }, (_, i) => (
        <group key={i}>
          <mesh>
            <sphereGeometry args={[1, 26, 5, i % 2 ? -Math.PI / 2 : Math.PI / 2, Math.PI, 1.23, 0.21]} />
            <meshBasicMaterial
              color="#8757ff"
              transparent
              depthWrite={false}
              opacity={0.18}
              side={DoubleSide}
            />
          </mesh>
          <mesh>
            <torusGeometry args={[1, 0.004, 6, 55, Math.PI]} />
            <meshBasicMaterial color="#a079ff" />
          </mesh>
          <mesh position={[0, 1, 0]}>
            <sphereGeometry args={[0.019, 12, 8]} />
            <meshBasicMaterial color="#d7c2ff" />
          </mesh>
        </group>
      ))}
    </group>
  );
}
