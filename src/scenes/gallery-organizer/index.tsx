import { useOpening } from '@/features/projects/shared/useOpening';
import { pointer } from '@/stage/hooks';

export default function ContactSheet() {
  const root = useOpening('gallery-organizer', (group, t, time) => {
    group.rotation.y = (1 - t) * (time ? pointer.x * 0.14 : 0);
    group.children.forEach((tile, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      tile.position.set(
        side * (1.14 - t * 1.05),
        0.82 - (i >> 1) * 0.42 + Math.sin(time * 0.45 + i) * 0.04,
        -0.5 + Math.sin(i),
      );
      tile.rotation.set(
        0.4 * Math.sin(i) * (1 - t),
        side * (1 - t) * 0.5,
        (1 - t) * Math.sin(i + time * 0.16) * 0.45,
      );
      tile.scale.setScalar(Math.max(0.001, 1 - t * 1.8));
    });
  });
  return (
    <group ref={root} visible={false}>
      {Array.from({ length: 10 }, (_, i) => (
        <group key={i}>
          <mesh>
            <boxGeometry args={[0.43, 0.45, 0.01]} />
            <meshBasicMaterial color="#d6c6ff" transparent opacity={0.13} depthWrite={false} />
          </mesh>
          <mesh position={[0, -0.17, 0.01]}>
            <planeGeometry args={[0.3, 0.008]} />
            <meshBasicMaterial color="#dfd3ff" transparent opacity={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
