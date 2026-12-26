import { ExtrudeGeometry, Shape } from 'three';

/** Rounded rectangle outline, centred on the origin. */
export function roundedRect(halfWidth: number, halfHeight: number, radius: number): Shape {
  const shape = new Shape();
  const r = Math.min(radius, halfWidth, halfHeight);
  shape.moveTo(-halfWidth + r, -halfHeight);
  shape.lineTo(halfWidth - r, -halfHeight);
  shape.absarc(halfWidth - r, -halfHeight + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(halfWidth, halfHeight - r);
  shape.absarc(halfWidth - r, halfHeight - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-halfWidth + r, halfHeight);
  shape.absarc(-halfWidth + r, halfHeight - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-halfWidth, -halfHeight + r);
  shape.absarc(-halfWidth + r, -halfHeight + r, r, Math.PI, Math.PI * 1.5, false);
  return shape;
}

/** A solid plate with soft polished edges, centred on the origin, facing +z. */
export function createPlateGeometry(
  halfWidth: number,
  halfHeight: number,
  radius: number,
  thickness: number,
  bevel = 0.02,
  segments = 10,
): ExtrudeGeometry {
  const b = Math.min(bevel, thickness / 2 - 1e-3);
  const geometry = new ExtrudeGeometry(roundedRect(halfWidth - b, halfHeight - b, radius - b), {
    depth: thickness - b * 2,
    bevelEnabled: true,
    bevelSize: b,
    bevelThickness: b,
    bevelSegments: 5,
    curveSegments: segments,
  });
  geometry.translate(0, 0, -(thickness - b * 2) / 2);
  return geometry;
}
