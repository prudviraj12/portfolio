import { clamp, easeInOutCubic, lerp, progressBetween, smoothstep } from '@/lib/math';
import { SAMPLE_PHOTOS } from '@/features/projects/gallery-organizer/photos';

/**
 * Where every photograph of the room is, at every moment of the page. No three.js in here, so it can be tested.
 *
 * Each formation belongs to an empty place that the layout keeps free for it (a `StageMarker`), so photographs never
 * lie under text by accident and every breakpoint is composed in CSS. Between two formations a photograph travels.
 */

/** Centre and size in CSS pixels, relative to the window. */
export interface Spot {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const SPOTS = [
  'room',
  'glass',
  'notes',
  'memories',
  'said-0',
  'said-1',
  'table',
  'stacks',
  'archive',
  'wall',
] as const;
export type SpotName = (typeof SPOTS)[number];
export type Spots = Record<SpotName, Spot>;

export interface Pose {
  /** Place in the window in CSS pixels, corrected for depth, so distance never moves anything out of its place. */
  x: number;
  y: number;
  /** Distance towards the visitor in world units. The page itself is at 0. */
  z: number;
  /** Long side of the picture in CSS pixels, as seen. */
  long: number;
  aspect: number;
  roll: number;
  yaw: number;
  pitch: number;
  alpha: number;
  blur: number;
  /** Width of the glass around the picture as a share of its long side. */
  rim: number;
  /** How much it drifts by itself. */
  drift: number;
  /** Light in the glass once the archive is closed. */
  seal: number;
}

export const pose = (): Pose => ({
  x: 0,
  y: 0,
  z: 0,
  long: 1,
  aspect: 1,
  roll: 0,
  yaw: 0,
  pitch: 0,
  alpha: 0,
  blur: 0,
  rim: 0.03,
  drift: 0,
  seal: 0,
});

const FIELDS = Object.keys(pose()) as (keyof Pose)[];
export function mix(out: Pose, to: Pose, t: number): void {
  if (t <= 0) return;
  for (const field of FIELDS) out[field] = lerp(out[field], to[field], t);
}

export interface Piece {
  photo: number;
  note: boolean;
  /** Position among the notes, or among the memories. */
  rank: number;
  aspect: number;
  /** Part of the picture that is shown: centre and enlargement. */
  crop: readonly [x: number, y: number, zoom: number];
  seed: number;
}

/** Ten pictures become thirty: each is also there twice as a closer shot, the way people photograph things. */
const CLOSER: Record<
  string,
  readonly [readonly [number, number, number, number], readonly [number, number, number, number]]
> = {
  lake: [
    [0.62, 0.52, 1.5, 0.78],
    [0.24, 0.42, 1.75, 1.3],
  ],
  whiteboard: [
    [0.3, 0.64, 1.6, 1.33],
    [0.66, 0.36, 1.8, 0.8],
  ],
  football: [
    [0.52, 0.5, 1.45, 1],
    [0.4, 0.62, 1.9, 1.33],
  ],
  notes: [
    [0.4, 0.62, 1.6, 1.2],
    [0.62, 0.34, 1.7, 0.78],
  ],
  kites: [
    [0.34, 0.3, 1.8, 0.8],
    [0.7, 0.6, 1.7, 1.25],
  ],
  'question-paper': [
    [0.42, 0.34, 1.55, 1.2],
    [0.66, 0.66, 1.7, 0.78],
  ],
  cake: [
    [0.5, 0.36, 1.6, 1.2],
    [0.5, 0.6, 1.5, 0.8],
  ],
  textbook: [
    [0.52, 0.32, 1.5, 1.25],
    [0.5, 0.62, 1.7, 0.78],
  ],
  rain: [
    [0.34, 0.34, 1.5, 0.8],
    [0.6, 0.72, 1.6, 1.3],
  ],
  diagram: [
    [0.64, 0.4, 1.6, 0.8],
    [0.34, 0.6, 1.6, 1.33],
  ],
};

export const PIECES: readonly Piece[] = [0, 1, 2].flatMap((take) => {
  const ranks = { study: take * 5, memory: take * 5 };
  return SAMPLE_PHOTOS.map((photo, index): Piece => {
    const closer = take ? CLOSER[photo.id]?.[take - 1] : undefined;
    const rank = ranks[photo.kind]++;
    return {
      photo: index,
      note: photo.kind === 'study',
      rank,
      aspect: closer?.[3] ?? photo.width / photo.height,
      crop: closer ? [closer[0], closer[1], closer[2]] : [0.5, 0.5, 1],
      seed: (index * 7 + take * 13) % 30,
    };
  });
});

/** How far the story has come. Everything follows from where the places of the page are, so it runs backwards too. */
export interface Flow {
  /** The room behind the glass of the phone comes closer. */
  arrive: number;
  /** The slider of the first comparison, 0 mixed to 1 sorted. */
  parted: number;
  gather: number;
  part: number;
  recede: number;
  stack: number;
  sink: number;
  file: number;
  close: number;
  hang: number;
  leave: number;
}

export function flowOf(spots: Spots, height: number, arrive: number, parted: number): Flow {
  const passed = (name: SpotName, from: number, to: number): number =>
    progressBetween(-spots[name].y / height, -from, -to);
  return {
    arrive,
    parted,
    gather: passed('room', 0.46, -0.12),
    part: passed('memories', 1.02, 0.6),
    recede: passed('table', 1.12, 0.74),
    stack: passed('stacks', 1.06, 0.66),
    sink: passed('stacks', 0.46, 0.16),
    file: passed('archive', 1.34, 1.16),
    close: passed('archive', 0.92, 0.5),
    hang: passed('wall', 1.24, 0.6),
    leave: passed('wall', 0.22, -0.12),
  };
}

/** A photograph sets off a little after the one before it. */
const late = (t: number, turn: number, lag = 0.45): number =>
  easeInOutCubic(progressBetween(t, turn * lag, turn * lag + 1 - lag));

type Lie = readonly [x: number, y: number, z: number, long: number, roll: number, yaw: number];

/** Around the pane that carries the first comparison: margins and corners, some far behind it. */
const LOOSE: readonly Lie[] = [
  [0.47, -0.43, 0.7, 0.24, -0.16, -0.3],
  [-0.49, -0.1, -0.8, 0.2, 0.1, 0.3],
  [0.49, 0.24, -0.6, 0.22, 0.12, -0.3],
  [-0.46, 0.46, 0.5, 0.2, -0.12, 0.3],
  [0.28, -0.5, -1.6, 0.2, 0.08, 0.1],
  [-0.2, 0.5, -1.9, 0.2, 0.1, -0.1],
  [0.33, 0.51, -1.2, 0.18, -0.09, 0.2],
  [0.06, -0.47, -2.8, 0.17, -0.1, 0.15],
  [-0.5, 0.2, -2.6, 0.16, -0.06, 0.3],
  [0.51, -0.08, -3, 0.16, 0.1, -0.3],
  [-0.38, -0.5, -3.4, 0.16, 0.12, 0.2],
  [0.08, 0.5, -3.8, 0.15, -0.08, -0.1],
  [0.2, 0.1, -4.4, 0.2, 0.07, 0.2],
  [-0.24, -0.05, -4.8, 0.2, -0.1, -0.2],
  [-0.02, 0.24, -5.4, 0.18, 0.05, 0.1],
];
/** One half of the parted cloud. The nearest are sharp, the rest is depth. */
const CLUSTER: readonly Lie[] = [
  [-0.24, -0.06, 0.35, 0.6, -0.08, 0.24],
  [0.2, 0.14, 0.8, 0.66, 0.07, -0.26],
  [0.03, -0.3, -0.7, 0.42, 0.06, 0.12],
  [0.44, -0.24, -1.2, 0.42, -0.1, -0.32],
  [-0.46, 0.3, -1, 0.4, 0.11, 0.3],
  [-0.04, 0.4, -1.8, 0.34, -0.05, 0.1],
  [0.47, 0.36, -2.3, 0.32, 0.09, -0.22],
  [-0.5, -0.32, -2.6, 0.3, -0.1, 0.26],
  [0.26, -0.46, -3, 0.28, 0.08, -0.1],
  [-0.28, 0.5, -3.4, 0.26, -0.09, 0.2],
  [0.6, 0.06, -3.8, 0.26, 0.05, -0.3],
  [-0.66, 0.02, -4.2, 0.24, -0.06, 0.3],
  [0.12, 0.02, -4.6, 0.26, 0.04, 0.1],
  [-0.16, -0.5, -5, 0.24, 0.1, 0.1],
  [0.36, 0.56, -5.4, 0.24, -0.08, -0.1],
];

const lieOn = (out: Pose, lie: Lie, spot: Spot, unit: number): void => {
  const z = lie[2];
  out.x = spot.x + lie[0] * spot.width;
  out.y = spot.y + lie[1] * spot.height;
  out.z = z;
  /* Seen size shrinks with distance, only less than it would in truth, so the far ones stay pictures. */
  out.long = (lie[3] * unit * 8) / (8 - z * 0.6);
  out.roll = lie[4];
  out.yaw = lie[5];
  out.pitch = lie[4] * 0.5;
  out.alpha = 1;
  out.blur = clamp(Math.abs(z + 0.4) * 0.62 - 0.55, 0, 2.6);
  out.rim = 0.028;
  out.drift = 1;
  out.seal = 0;
};

const other = pose();

/** Notes on the right, memories on the left, in the order in which the visitor meets them everywhere on the page. */
export function place(out: Pose, piece: Piece, spots: Spots, flow: Flow, wide: boolean, calm: boolean): void {
  const { note, rank } = piece;
  const { room, notes, memories, table, stacks, archive, wall } = spots;
  const turn = rank / 14;
  out.aspect = piece.aspect;

  /* 1. A loose cloud around the glass. The slider parts it as well. */
  const lie = LOOSE[(rank * 2 + (note ? 1 : 0)) % 15]!;
  const side = rank % 2 ? 1 : -1;
  lieOn(
    out,
    [lie[0] * side, lie[1], lie[2] - (note ? 0.3 : 0), lie[3], lie[4] * side, lie[5] * side],
    room,
    Math.min(room.height * 1.05, room.width * 1.3),
  );
  const half = room.x + (note ? 0.25 : -0.25) * room.width + (out.x - room.x) * 0.5;
  out.x = lerp(out.x, wide ? half : out.x, late(flow.parted, turn));
  if (!wide)
    out.y = lerp(
      out.y,
      room.y + (note ? 0.25 : -0.25) * room.height + (out.y - room.y) * 0.5,
      late(flow.parted, turn),
    );
  out.z -= 7.5 * (1 - easeInOutCubic(flow.arrive));
  out.blur += 1.6 * (1 - flow.arrive);
  out.alpha = smoothstep(0, 0.25, flow.arrive);

  const go = (t: number, lag?: number): number => {
    if (!calm) return late(t, turn, lag);
    return t < 0.5 ? 0 : 1;
  };
  /* Without motion a photograph fades out in one place and in again in the next. It never travels. */
  const fade = (t: number): number => (calm ? smoothstep(0, 0.4, Math.abs(t - 0.5)) : 1);
  let alpha = 1;

  /* 2. Beside the two paragraphs, still mixed, then every picture goes over to its own side. */
  if (flow.gather > 0) {
    const own = note ? notes : memories;
    const foreign = note ? memories : notes;
    const across = calm
      ? 1
      : easeInOutCubic(progressBetween(flow.part, (rank % 5) * 0.09, (rank % 5) * 0.09 + 0.62));
    const here = rank % 2 ? own : foreign;
    const unit = (spot: Spot): number => Math.min(spot.height, spot.width * 0.62) * 0.92;
    const spin = note ? 1 : -1;
    const at = CLUSTER[rank]!;
    lieOn(other, [at[0] * spin, at[1], at[2], at[3], at[4], at[5] * spin], here, unit(here));
    if (here !== own && across > 0) {
      other.x += (own.x - here.x) * across;
      other.y += (own.y - here.y) * across;
      /* Over and back in depth, so the two halves pass each other and never collide. */
      other.z += Math.sin(Math.PI * across) * (note ? -1.4 : -2.6);
      other.roll += Math.sin(Math.PI * across) * 0.2 * spin;
    }
    other.aspect = piece.aspect;
    mix(out, other, go(flow.gather, 0.3));
    alpha *= fade(flow.gather);
  }

  /* 3. During the simulation the room steps back. A few wait above each tray. */
  if (flow.recede > 0) {
    const spin = note ? 1 : -1;
    const near = rank < 5 && wide;
    const row = rank % 5;
    other.x = near
      ? table.x + spin * table.width * (0.405 + (row % 2 ? 0.055 : -0.05) - row * 0.004)
      : table.x + spin * table.width * (0.2 + ((rank * 0.37) % 0.36));
    other.y = near
      ? table.y + table.height * (-0.46 + row * 0.105)
      : table.y + table.height * (((rank * 0.53) % 1) * 1.1 - 0.62);
    other.z = near ? -1.4 - row * 0.75 : -5 - (rank % 4) * 0.5;
    other.long = Math.min(table.height * 0.3, table.width * 0.2) * (near ? 1 - row * 0.09 : 0.52);
    other.aspect = piece.aspect;
    other.roll = Math.sin(rank * 2.3) * 0.14;
    other.yaw = -spin * 0.42;
    other.pitch = 0.05;
    other.alpha = near ? 1 : wide ? 0.5 : 0.3;
    other.blur = near ? 0.5 + row * 0.24 : 2.4;
    other.rim = 0.03;
    other.drift = 0;
    other.seal = 0;
    mix(out, other, go(flow.recede, 0.35));
    alpha *= fade(flow.recede);
  }

  if (note) {
    /* 4. Three neat stacks stand on the edge of the phone and are taken in. */
    if (flow.stack > 0) {
      const stack = rank % 3;
      const depth = Math.floor(rank / 3);
      const long = Math.min(stacks.height * 0.8, stacks.width * 0.36);
      const gone = calm ? 0 : easeInOutCubic(progressBetween(flow.sink, stack * 0.14, 0.7 + stack * 0.14));
      other.x = stacks.x + (stack - 1) * stacks.width * 0.33 + depth * long * 0.028;
      other.y = stacks.y + stacks.height * 0.5 - long * 0.36 - depth * long * 0.05 + gone * long * 1.05;
      other.z = -0.25 - depth * 0.34;
      other.long = long;
      other.aspect = 0.76;
      other.roll = Math.sin(rank * 5.1) * 0.035 * (1 - gone);
      other.yaw = -0.16;
      other.pitch = 0;
      other.alpha = 1 - smoothstep(0.85, 1, gone);
      other.blur = 0;
      other.rim = 0.03;
      other.drift = 0;
      other.seal = 0;
      mix(out, other, go(flow.stack, 0.5));
      alpha *= fade(flow.stack);
    }
    /* 5. The archive: every note between two sheets of glass, one behind the other, closing while it is read about. */
    if (flow.file > 0) {
      const depth = rank;
      const shut = calm ? 1 : easeInOutCubic(flow.close);
      const long = Math.min(archive.height * 0.74, archive.width * 0.56);
      const gap = lerp(0.115, 0.066, shut);
      other.x = archive.x + (depth - 3.5) * long * gap * 1.5;
      other.y = archive.y - (depth - 3.5) * long * gap * 0.52;
      other.z = 0.5 - depth * lerp(0.42, 0.26, shut);
      other.long = long;
      other.aspect = 0.76;
      other.roll = 0;
      other.yaw = lerp(0.86, 0.66, shut);
      other.pitch = 0.1;
      other.alpha = depth < 8 ? 1 : 0;
      other.blur = depth * 0.05;
      other.rim = 0.075;
      other.drift = 0;
      other.seal = shut;
      const swap = flow.file < 0.5 ? 0 : 1;
      mix(out, other, swap);
      alpha *= smoothstep(0, 0.4, Math.abs(flow.file - 0.5));
    }
    out.alpha *= alpha;
    return;
  }

  /* 6. The memories step out of the picture, and what remains in the end is one calm wall. */
  if (flow.stack > 0) {
    Object.assign(other, out);
    other.z = out.z - 3;
    other.x = out.x - 0.1 * table.width;
    other.alpha = 0;
    mix(out, other, calm ? go(flow.stack) : smoothstep(0, 0.7, flow.stack));
  }
  if (flow.hang > 0) {
    const columns = wide ? 5 : 4;
    const row = Math.floor(rank / columns);
    /* Shifted from row to row, so two shots of the same thing never hang above each other. */
    const at = wide ? ((rank % 5) + row * 2) % 5 : rank % 4;
    const tile = Math.min((wall.width * 0.98) / (columns * 0.82), (wall.height * 0.98) / 3.1);
    const across = at - (columns - 1) / 2;
    const gap = tile * 0.07;
    other.x = wall.x + across * (tile * 0.76 + gap);
    other.y = wall.y + (row - 1) * (tile + gap);
    /* A shallow curve around whoever stands in front of it. */
    other.z = -0.55 + across * across * 0.09;
    other.long = tile;
    other.aspect = 0.76;
    other.roll = 0;
    other.yaw = -across * 0.075;
    other.pitch = 0;
    other.alpha = 1;
    other.blur = 0;
    other.rim = 0.022;
    other.drift = 0;
    other.seal = 0;
    if (flow.hang < 1 && !calm) {
      /* They come out of the depth, each straight to its own place. */
      const t = late(flow.hang, ((at + row * 2) % 7) / 7, 0.4);
      other.z -= (1 - t) * 6;
      other.x += (1 - t) * wall.width * 0.16;
      other.yaw += (1 - t) * 0.6;
      other.blur = (1 - t) * 2.4;
      other.alpha = smoothstep(0, 0.45, t);
    } else other.alpha = calm ? smoothstep(0.1, 0.6, flow.hang) : 1;
    const gone = calm ? 0 : smoothstep(0, 1, flow.leave);
    other.z -= gone * 2.5;
    other.alpha *= row < 3 ? 1 - smoothstep(0, 1, flow.leave) : 0;
    mix(out, other, 1);
  }
  out.alpha *= alpha;
}
