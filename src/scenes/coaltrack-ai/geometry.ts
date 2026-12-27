import { BufferAttribute, InstancedBufferGeometry } from 'three';
import { BAY } from '@/features/projects/coaltrack-ai/drift';

/** What a surface is made of. The numbers are read by the shader. */
export const STEEL = 0;
export const TIMBER = 1;
export const RAIL = 2;
export const RUBBER = 3;
export const PIPE = 4;

type Point = readonly [number, number, number];
const TAU = Math.PI * 2;

/** The steel arch: upright legs and a round roof. */
export const SPRING = 1.3;
export const RADIUS = 2.04;
/** The rock behind it. */
export const ROCK = 2.42;

/**
 * Collects one bay of the drift. x goes to the right, y up and z forward, so that the bay repeats every `BAY` metres.
 * Everything that is fixed to the walls becomes one geometry and one draw call.
 */
class Bay {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  /** Material, number of the part, and its own coordinates along and across. */
  private readonly part: number[] = [];
  private readonly index: number[] = [];
  private count = 0;

  private vertex(p: Point, n: Point, kind: number, id: number, u: number, v: number): number {
    this.position.push(...p);
    this.normal.push(...n);
    this.part.push(kind, id, u, v);
    return this.count++;
  }

  private quad(a: number, b: number, c: number, d: number): void {
    this.index.push(a, b, c, a, c, d);
  }

  /** A beam between two points of the same bay. `up` is the direction of its height. */
  beam(kind: number, id: number, from: Point, to: Point, up: Point, width: number, height: number): void {
    const along: Point = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const length = Math.hypot(...along);
    const t: Point = [along[0] / length, along[1] / length, along[2] / length];
    const side: Point = [
      t[1] * up[2] - t[2] * up[1],
      t[2] * up[0] - t[0] * up[2],
      t[0] * up[1] - t[1] * up[0],
    ];
    const at = (end: Point, a: number, b: number): Point => [
      end[0] + side[0] * a + up[0] * b,
      end[1] + side[1] * a + up[1] * b,
      end[2] + side[2] * a + up[2] * b,
    ];
    const w = width / 2;
    const h = height / 2;
    const corners: readonly (readonly [number, number])[] = [
      [-w, h],
      [w, h],
      [w, -h],
      [-w, -h],
    ];
    corners.forEach(([a, b], i) => {
      const [c, d] = corners[(i + 1) % 4]!;
      const flat = i % 2 === 0 ? (b > 0 ? 1 : -1) : 0;
      const lean = i % 2 === 1 ? (a > 0 ? 1 : -1) : 0;
      const n: Point = [
        up[0] * flat + side[0] * lean,
        up[1] * flat + side[1] * lean,
        up[2] * flat + side[2] * lean,
      ];
      this.quad(
        this.vertex(at(from, a, b), n, kind, id, 0, i * 0.2),
        this.vertex(at(from, c, d), n, kind, id, 0, i * 0.2 + 0.18),
        this.vertex(at(to, c, d), n, kind, id, length, i * 0.2 + 0.18),
        this.vertex(at(to, a, b), n, kind, id, length, i * 0.2),
      );
    });
    for (const [end, sign] of [
      [from, -1],
      [to, 1],
    ] as const) {
      const n: Point = [t[0] * sign, t[1] * sign, t[2] * sign];
      const [a, b, c, d] = corners.map(([p, q]) => this.vertex(at(end, p, q), n, kind, id, p, q));
      this.quad(a!, b!, c!, d!);
    }
  }

  /** A round section that follows a line. */
  tube(
    kind: number,
    id: number,
    path: (t: number) => Point,
    size: number | ((t: number) => number),
    steps: number,
    sides: number,
  ): void {
    let last: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const c = path(i / steps);
      const radius = typeof size === 'number' ? size : size(i / steps);
      const ring: number[] = [];
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * TAU;
        const n: Point = [Math.cos(a), Math.sin(a), 0];
        ring.push(
          this.vertex([c[0] + n[0] * radius, c[1] + n[1] * radius, c[2]], n, kind, id, c[2], j / sides),
        );
      }
      if (last.length)
        for (let j = 0; j < sides; j++) this.quad(last[j]!, last[j + 1]!, ring[j + 1]!, ring[j]!);
      last = ring;
    }
  }

  /** Turned around a vertical line. The outline gives heights and radii from top to bottom. */
  lathe(
    kind: (step: number) => number,
    id: number,
    at: Point,
    outline: readonly (readonly [number, number])[],
    sides: number,
  ): void {
    outline.slice(1).forEach(([y2, r2], i) => {
      const [y1, r1] = outline[i]!;
      const edge = Math.hypot(y2 - y1, r2 - r1) || 1;
      const flat = (r2 - r1) / edge;
      const out = -(y2 - y1) / edge;
      let last: readonly [number, number] | null = null;
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * TAU;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const n: Point = [c * out, flat, s * out];
        const one = this.vertex([at[0] + c * r1, at[1] + y1, at[2] + s * r1], n, kind(i), id, j / sides, y1);
        const two = this.vertex([at[0] + c * r2, at[1] + y2, at[2] + s * r2], n, kind(i), id, j / sides, y2);
        if (last) this.quad(last[0], last[1], two, one);
        last = [one, two];
      }
    });
  }

  /** The arch itself: a channel section, open towards the rock, swept along legs and roof. */
  arch(id: number, z: number): void {
    const w = 0.075;
    /* Distance from the inner line outwards, and along the drift. */
    const section: readonly (readonly [number, number])[] = [
      [0, -w * 0.45],
      [0, w * 0.45],
      [0.075, w * 0.62],
      [0.085, w * 1.25],
      [0.115, w * 1.25],
      [0.115, -w * 1.25],
      [0.085, -w * 1.25],
      [0.075, -w * 0.62],
    ];
    const line: { at: readonly [number, number]; out: readonly [number, number]; u: number }[] = [];
    for (let i = 0; i <= 3; i++)
      line.push({ at: [-RADIUS, -0.15 + (i / 3) * (SPRING + 0.15)], out: [-1, 0], u: (i / 3) * SPRING });
    for (let i = 1; i < 22; i++) {
      const a = Math.PI - (i / 22) * Math.PI;
      line.push({
        at: [Math.cos(a) * RADIUS, SPRING + Math.sin(a) * RADIUS],
        out: [Math.cos(a), Math.sin(a)],
        u: SPRING + (i / 22) * Math.PI * RADIUS,
      });
    }
    for (let i = 3; i >= 0; i--)
      line.push({
        at: [RADIUS, -0.15 + (i / 3) * (SPRING + 0.15)],
        out: [1, 0],
        u: SPRING * 2 + Math.PI * RADIUS - (i / 3) * SPRING,
      });
    section.forEach(([out, along], k) => {
      const [out2, along2] = section[(k + 1) % section.length]!;
      const edge = Math.hypot(out2 - out, along2 - along);
      const nOut = -(along2 - along) / edge;
      const nAlong = (out2 - out) / edge;
      let last: readonly [number, number] | null = null;
      for (const { at, out: dir, u } of line) {
        const n: Point = [dir[0] * nOut, dir[1] * nOut, nAlong];
        const a = this.vertex(
          [at[0] + dir[0] * out, at[1] + dir[1] * out, z + along],
          n,
          STEEL,
          id,
          u,
          k * 0.13,
        );
        const b = this.vertex(
          [at[0] + dir[0] * out2, at[1] + dir[1] * out2, z + along2],
          n,
          STEEL,
          id,
          u,
          k * 0.13 + 0.12,
        );
        if (last) this.quad(last[0], a, b, last[1]);
        last = [a, b];
      }
    });
  }

  build(instances: number): InstancedBufferGeometry {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    geometry.setAttribute('aPart', new BufferAttribute(new Float32Array(this.part), 4));
    geometry.setIndex(this.index);
    geometry.instanceCount = instances;
    return geometry;
  }
}

const around = (a: number, r: number): readonly [number, number] => [
  Math.cos(a) * r,
  SPRING + Math.sin(a) * r,
];

/** Numbers of parts that are not in every bay. The shader decides. */
export const PART = {
  arch: 1,
  board: 10,
  joint: 40,
  sleeper: 50,
  rail: 60,
  cable: 70,
  hanger: 75,
  pipe: 80,
  flange: 81,
  plug: 90,
};

export function bayGeometry(instances: number): InstancedBufferGeometry {
  const bay = new Bay();
  bay.arch(PART.arch, 0);

  /* Where the three pieces of an arch overlap, they are clamped together. */
  for (const a of [0.86, Math.PI - 0.86]) {
    const [x, y] = around(a, RADIUS + 0.03);
    const out: Point = [Math.cos(a), Math.sin(a), 0];
    const along: Point = [-Math.sin(a), Math.cos(a), 0];
    for (const k of [-0.16, 0.16])
      bay.beam(
        STEEL,
        PART.joint,
        [x + along[0] * (k - 0.028), y + along[1] * (k - 0.028), 0],
        [x + along[0] * (k + 0.028), y + along[1] * (k + 0.028), 0],
        out,
        0.23,
        0.085,
      );
  }

  /* Boards behind the arches keep small stones where they are. */
  const boards = 17;
  for (let i = 0; i < boards; i++) {
    const a = 0.1 + (i / (boards - 1)) * (Math.PI - 0.2);
    const [x, y] = around(a, RADIUS + 0.145);
    bay.beam(
      TIMBER,
      PART.board + i,
      [x, y, -0.04],
      [x, y, BAY + 0.04],
      [Math.cos(a), Math.sin(a), 0],
      0.2,
      0.035,
    );
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 2; i++) {
      const y = 0.55 + i * 0.52;
      const x = side * (RADIUS + 0.145);
      bay.beam(
        TIMBER,
        PART.board + boards + (side > 0 ? 2 : 0) + i,
        [x, y, -0.04],
        [x, y, BAY + 0.04],
        [side, 0, 0],
        0.22,
        0.035,
      );
    }

  for (const x of [-0.42, 0.42]) {
    bay.beam(RAIL, PART.rail, [x, 0.075, 0], [x, 0.075, BAY], [0, 1, 0], 0.11, 0.02);
    bay.beam(RAIL, PART.rail, [x, 0.115, 0], [x, 0.115, BAY], [0, 1, 0], 0.022, 0.07);
    bay.beam(RAIL, PART.rail + 1, [x, 0.165, 0], [x, 0.165, BAY], [0, 1, 0], 0.055, 0.035);
  }
  for (let i = 0; i < 2; i++) {
    const z = BAY * (0.25 + i * 0.5);
    bay.beam(TIMBER, PART.sleeper + i, [-0.78, 0.02, z], [0.78, 0.02, z], [0, 1, 0], 0.2, 0.09);
  }

  /* Cables on the right wall, hung up at every arch. */
  const cables = [
    { y: 1.62, r: 0.036, sag: 0.13 },
    { y: 1.5, r: 0.024, sag: 0.17 },
    { y: 1.4, r: 0.03, sag: 0.11 },
  ];
  cables.forEach(({ y, r, sag }, i) => {
    const x = Math.sqrt(RADIUS ** 2 - (y - SPRING) ** 2) - 0.07;
    bay.tube(RUBBER, PART.cable + i, (t) => [x, y - 4 * sag * t * (1 - t), t * BAY], r, 9, 7);
    bay.beam(STEEL, PART.hanger, [x + 0.08, y - 0.02, 0], [x - 0.05, y - 0.04, 0], [0, 1, 0], 0.03, 0.02);
  });

  /* A pipe low on the left wall, with a flange at every third arch. */
  bay.tube(PIPE, PART.pipe, (t) => [-RADIUS + 0.19, 0.62, t * BAY], 0.095, 1, 14);
  bay.tube(
    PIPE,
    PART.flange,
    (t) => [-RADIUS + 0.19, 0.62, 0.66 + (t < 0.4 ? 0 : t > 0.6 ? 0.07 : t * 0.07)],
    (t) => (t < 0.1 || t > 0.9 ? 0.09 : 0.15),
    5,
    14,
  );
  return bay.build(instances);
}

/** Here the cable that came along the whole way is not connected to anything. */
export function looseEndGeometry(): InstancedBufferGeometry {
  const bay = new Bay();
  const y = 1.62;
  const x = Math.sqrt(RADIUS ** 2 - (y - SPRING) ** 2) - 0.07;
  /* Leaves its hanger, sags into the room and hangs straight down. */
  const cable = (t: number): Point => {
    const drop = Math.min(1, t * 1.7);
    const reach = Math.sin(drop * Math.PI * 0.5);
    return [x - 0.62 * reach, y + 0.1 * Math.sin(drop * Math.PI) - 0.86 * t * t, 0.34 * reach];
  };
  bay.tube(RUBBER, PART.plug, cable, 0.036, 26, 9);
  const [px, py, pz] = cable(1);
  /* Rubber grip, steel collar and the open mouth of the plug. */
  const outline: readonly (readonly [number, number])[] = [
    [0.05, 0.037],
    [0, 0.05],
    [-0.09, 0.056],
    [-0.1, 0.07],
    [-0.13, 0.07],
    [-0.14, 0.062],
    [-0.27, 0.062],
    [-0.275, 0.07],
    [-0.31, 0.07],
    [-0.31, 0.05],
    [-0.22, 0.047],
  ];
  bay.lathe((i) => (i < 3 ? RUBBER : RAIL), PART.plug, [px, py, pz], outline, 18);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.5;
    const pin: Point = [px + Math.cos(a) * 0.024, py - 0.22, pz + Math.sin(a) * 0.024];
    bay.beam(RAIL, PART.plug, pin, [pin[0], pin[1] - 0.06, pin[2]], [1, 0, 0], 0.012, 0.012);
  }
  return bay.build(1);
}

/** The rock around it as a fine net: x runs once around the section, z along the bay. The shader gives it its form. */
export function shellGeometry(instances: number, around_: number, along: number): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  const position: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= along; j++)
    for (let i = 0; i <= around_; i++) position.push(i / around_, 0, (j / along) * BAY);
  for (let j = 0; j < along; j++)
    for (let i = 0; i < around_; i++) {
      const a = j * (around_ + 1) + i;
      index.push(a, a + 1, a + around_ + 2, a, a + around_ + 2, a + around_ + 1);
    }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(index);
  geometry.instanceCount = instances;
  return geometry;
}
