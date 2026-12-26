/**
 * How a sheet of paper bends while it is bound into a spine. Paper does not stretch, and one of its edges is glued to a
 * straight line. The only surfaces that allow both are cones with their tip on that line, and cylinders, which are
 * cones with a tip that is very far away. So a sheet is described by the tip and by the angle in which the paper runs at
 * each distance from the spine. The shader does the same sums as `placeOnSheet`, see `SHEET_GLSL`.
 *
 * The height of a page is 1 everywhere. x runs from the spine to the outer edge, y upwards from the middle of the
 * page, z towards the reader. An angle of 0 lies on the right, PI on the left.
 */
export interface Bend {
  /** Angle at the spine. */
  a: number;
  /** Angle at the corner that is being led. */
  b: number;
  /** Share of the way to that corner where the bend begins. */
  m: number;
  /** Which corner leads: 1 is the lower one, -1 the upper one, near 0 the whole edge at once. */
  s: number;
}

export const FLAT: Bend = { a: 0, b: 0, m: 0, s: 0 };

/** Distance of the tip below the page when a corner leads completely. Decides how large a lifted corner is. */
const REACH = 0.5;
/** Below this the tip is so far away that the cone is a cylinder. */
const STRAIGHT = 0.02;
const STEPS = 20;

export type Point = [number, number, number];

/** Where a point of the flat page is in space, and which way its front looks. */
export function placeOnSheet(bend: Bend, width: number, x: number, y: number, front?: Point): Point {
  const flip = bend.s < 0 ? -1 : 1;
  const reach = REACH / Math.max(Math.abs(bend.s), STRAIGHT);
  const tip = -0.5 - reach;
  const up = y * flip - tip;
  const radius = Math.hypot(x, up);
  const turn = Math.atan2(x, up);
  const corner = Math.atan2(width, reach);
  const step = turn / STEPS;
  const [c, s] = [Math.cos(step), Math.sin(step)];
  /* Walk along the paper: g points from the tip to the place, t is the direction in which the paper runs. */
  let [gx, gy, gz] = [0, 1, 0];
  let angle = bend.a;
  let [tx, ty, tz] = [Math.cos(angle), 0, Math.sin(angle)];
  for (let i = 0; i < STEPS; i++) {
    const k = Math.min(Math.max((((i + 0.5) * step) / corner - bend.m) / (1 - bend.m), 0), 1);
    const next = bend.a + (bend.b - bend.a) * k * k * (3 - 2 * k);
    const [cd, sd] = [Math.cos(next - angle), Math.sin(next - angle)];
    angle = next;
    const [nx, ny, nz] = [ty * gz - tz * gy, tz * gx - tx * gz, tx * gy - ty * gx];
    tx = tx * cd + nx * sd;
    ty = ty * cd + ny * sd;
    tz = tz * cd + nz * sd;
    const [hx, hy, hz] = [gx, gy, gz];
    gx = hx * c + tx * s;
    gy = hy * c + ty * s;
    gz = hz * c + tz * s;
    tx = tx * c - hx * s;
    ty = ty * c - hy * s;
    tz = tz * c - hz * s;
  }
  if (front) {
    front[0] = ty * gz - tz * gy;
    front[1] = (tz * gx - tx * gz) * flip;
    front[2] = tx * gy - ty * gx;
  }
  return [gx * radius, (gy * radius + tip) * flip, gz * radius];
}

/** The same in GLSL. `bend` is (a, b, m, s). */
export const SHEET_GLSL = /* glsl */ `
vec3 placeOnSheet(vec4 bend, float width, vec2 q, out vec3 front) {
  float flip = bend.w < 0.0 ? -1.0 : 1.0;
  float reach = ${REACH.toFixed(3)} / max(abs(bend.w), ${STRAIGHT.toFixed(3)});
  float tip = -0.5 - reach;
  float up = q.y * flip - tip;
  float radius = length(vec2(q.x, up));
  float turn = atan(q.x, up);
  float corner = atan(width, reach);
  float walk = turn / ${STEPS.toFixed(1)};
  float c = cos(walk), s = sin(walk);
  vec3 g = vec3(0.0, 1.0, 0.0);
  float angle = bend.x;
  vec3 t = vec3(cos(angle), 0.0, sin(angle));
  for (int i = int(min(width, 0.0)); i < ${STEPS}; i++) {
    float k = clamp(((float(i) + 0.5) * walk / corner - bend.z) / (1.0 - bend.z), 0.0, 1.0);
    float next = mix(bend.x, bend.y, k * k * (3.0 - 2.0 * k));
    float d = next - angle;
    angle = next;
    t = t * cos(d) + cross(t, g) * sin(d);
    vec3 h = g;
    g = h * c + t * s;
    t = t * c - h * s;
  }
  front = cross(t, g);
  front.y *= flip;
  vec3 p = g * radius;
  p.y = (p.y + tip) * flip;
  return p;
}
`;

export interface Eye {
  x: number;
  y: number;
  /** Distance from the page, in page heights. */
  distance: number;
}

/** Where the reader sees a point in space on the plane of the page. */
export function project([x, y, z]: Point, eye: Eye): [number, number] {
  const k = eye.distance / Math.max(eye.distance - z, 0.05);
  return [eye.x + (x - eye.x) * k, eye.y + (y - eye.y) * k];
}
