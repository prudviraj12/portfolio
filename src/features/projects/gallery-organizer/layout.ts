import { easeInOutCubic, lerp, progressBetween } from '@/lib/math';
import { SAMPLE_PHOTOS } from './photos';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const ratioOf = (id: string): number => {
  const photo = SAMPLE_PHOTOS.find((candidate) => candidate.id === id);
  return photo ? photo.width / photo.height : 1;
};

/** The camera roll: equal cells in the order in which the pictures were taken. */
export function mixedLayout(width: number, height: number, gap: number): Map<string, Box> {
  let best = { columns: 5, cell: 0, tall: 0 };
  for (const columns of [2, 3, 4, 5]) {
    const rows = Math.ceil(SAMPLE_PHOTOS.length / columns);
    const wide = (width - gap * (columns - 1)) / columns;
    const tall = Math.min((height - gap * (rows - 1)) / rows, wide * 1.12);
    const cell = Math.min(wide, tall * 1.7);
    if (cell * tall > best.cell * best.tall) best = { columns, cell, tall };
  }
  return new Map(
    SAMPLE_PHOTOS.map((photo, i) => [
      photo.id,
      {
        x: (i % best.columns) * (best.cell + gap),
        y: Math.floor(i / best.columns) * (best.tall + gap),
        width: best.cell,
        height: best.tall,
      },
    ]),
  );
}

/** Rows of whole pictures, each row filling the width, scaled down together when they would be too tall. */
function rowsOf(rows: readonly (readonly string[])[], area: Box, gap: number): [string, Box][] {
  const heights = rows.map((row) => {
    const ratios = row.reduce((sum, id) => sum + ratioOf(id), 0);
    return (area.width - gap * (row.length - 1)) / ratios;
  });
  const natural = heights.reduce((sum, value) => sum + value, 0);
  const shrink = Math.min(1, (area.height - gap * (rows.length - 1)) / natural);
  const placed: [string, Box][] = [];
  let { y } = area;
  rows.forEach((row, i) => {
    const height = heights[i]! * shrink;
    let { x } = area;
    for (const id of row) {
      const width = height * ratioOf(id);
      placed.push([id, { x, y, width, height }]);
      x += width + gap;
    }
    y += height + gap;
  });
  return placed;
}

export interface Shelves {
  boxes: Map<string, Box>;
  /** Where the two labels go. */
  archive: { x: number; y: number };
  memories: { x: number; y: number };
}

const DOCUMENTS = [
  ['notes', 'question-paper', 'textbook'],
  ['whiteboard', 'diagram'],
] as const;
const MEMORIES = [
  ['football', 'kites', 'cake'],
  ['lake', 'rain'],
] as const;

/** Two places, memories first, as everywhere on the page. Side by side on wide screens, one above the other on phones. */
export function sortedLayout(width: number, height: number, gap: number, label: number): Shelves {
  const beside = width > height * 1.15;
  const space = beside ? Math.max(gap * 4, width * 0.06) : gap * 1.5;
  const first: Box = beside
    ? { x: 0, y: label, width: (width - space) / 2, height: height - label }
    : { x: 0, y: label, width, height: (height - space) / 2 - label };
  const second: Box = beside
    ? { ...first, x: first.width + space }
    : { ...first, y: (height + space) / 2 + label };
  return {
    boxes: new Map([...rowsOf(MEMORIES, first, gap), ...rowsOf(DOCUMENTS, second, gap)]),
    archive: { x: second.x, y: second.y - label },
    memories: { x: first.x, y: first.y - label },
  };
}

/** Pictures set off one after the other, so a slow drag reads as sorting and not as a crossfade. */
export function between(from: Box, to: Box, amount: number, index: number, count: number): Box {
  const lag = 0.36;
  const start = (index / Math.max(count - 1, 1)) * lag;
  const t = easeInOutCubic(progressBetween(amount, start, start + 1 - lag));
  return {
    x: lerp(from.x, to.x, t),
    y: lerp(from.y, to.y, t),
    width: lerp(from.width, to.width, t),
    height: lerp(from.height, to.height, t),
  };
}
