import { useOpening } from '@/features/projects/shared/useOpening';

export default function Scanner() {
  const root = useOpening('ledgerly', (group, t) => {
    group.children.forEach((line, i) => {
      line.scale.x = 0.6 + t * 0.45;
      line.position.y = -0.045 - 0.014 * i;
      line.visible = t > 0.38 + i * 0.014;
    });
  });
  return (
    <group ref={root} visible={false}>
      {Array.from({ length: 14 }, (_, i) => (
        <mesh position-z={0.12} key={i}>
          <planeGeometry args={[2.04, i === 0 ? 0.016 : 0.005]} />
          <meshBasicMaterial transparent opacity={0.84 / (i + 1)} color="#59ffbe" depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}
