import { useOpening } from '@/features/projects/shared/useOpening';
import { DoubleSide } from 'three';

export default function Press() {
  const root = useOpening('digital-xerox', (group, t) => {
    group.children.forEach((page, i) => {
      const side = i === 0 ? 1 : -1;
      page.scale.setScalar(Math.min(1, t * 4));
      page.rotation.set(0.07 * (1 - t), side * (1 - t) * 1.32, side * (1 - t) * 0.25);
      page.position.x = side * (0.32 + t * 0.42);
      page.position.z = -0.45 + t * 0.37;
    });
  });
  return (
    <group ref={root} visible={false}>
      {[1, -1].map((side) => (
        <group key={side}>
          <mesh position-x={side * 0.36}>
            <planeGeometry args={[0.72, 1.97]} />
            <meshBasicMaterial color={side === 1 ? '#f3ead8' : '#c8bca4'} side={DoubleSide} />
          </mesh>
          {Array.from({ length: 9 }, (_, i) => (
            <mesh key={i} position={[side * 0.36, 0.76 - i * 0.16, 0.008]}>
              <planeGeometry args={[i % 4 === 0 ? 0.34 : 0.51, i === 0 ? 0.12 : 0.03]} />
              <meshBasicMaterial color="#1d3fd1" />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}
