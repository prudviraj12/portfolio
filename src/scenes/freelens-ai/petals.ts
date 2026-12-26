import { BufferGeometry, Float32BufferAttribute } from 'three';

/**
 * One segment of a spherical shell, like a slice of orange peel, with softly rounded edges. Outer and inner side
 * are two sheets that meet at the rim, so the piece has a real thickness from every side.
 */
export function createPetal(
  radius: number,
  /** Half of its width in radians at the equator. */
  half: number,
  /** From pole to pole, in radians away from the equator. */
  reach: number,
  thickness: number,
  columns = 22,
  rows = 46,
): BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  const point = (u: number, v: number, side: number): void => {
    const latitude = v * reach;
    /* Even gaps between neighbours: the angle grows a little towards the poles. */
    const longitude = u * (half - 0.028 / Math.max(Math.cos(latitude), 0.2));
    const rim = Math.max(Math.abs(u) ** 9, Math.abs(v) ** 16);
    const r = radius + side * thickness * 0.5 * Math.sqrt(Math.max(1 - rim, 0));
    positions.push(
      r * Math.cos(latitude) * Math.sin(longitude),
      r * Math.sin(latitude),
      r * Math.cos(latitude) * Math.cos(longitude),
    );
  };
  for (const side of [1, -1]) {
    const base = positions.length / 3;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= columns; i++) {
        /* More points near the rim, where the surface bends. */
        const soft = (t: number): number => Math.sin((t - 0.5) * Math.PI);
        point(soft(i / columns), soft(j / rows), side);
      }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < columns; i++) {
        const a = base + j * (columns + 1) + i;
        const [b, c, d] = [a + 1, a + columns + 1, a + columns + 2];
        if (side > 0) index.push(a, b, d, a, d, c);
        else index.push(a, d, b, a, c, d);
      }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
