import { describe, expect, it } from 'vitest';
import { placeOnSheet, type Bend, type Point } from '@/features/education/bend';
import { Leaves } from '@/features/education/leaves';

const WIDTH = 0.72;
const bends: Bend[] = [
  { a: 0, b: 0, m: 0, s: 1 },
  { a: 0, b: 1.4, m: 0.86, s: 1 },
  { a: 0, b: 1.4, m: 0.86, s: -1 },
  { a: 0.6, b: 1.7, m: 0.2, s: 0.4 },
  { a: 2.2, b: 1.3, m: 0, s: 0.2 },
  { a: Math.PI, b: Math.PI, m: 0, s: 0 },
];
const distance = (p: Point, q: Point): number => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

describe('a sheet of paper', () => {
  it.each(bends)('does not stretch in any direction: %o', (bend) => {
    const step = 1e-3;
    for (const x of [0.05, 0.3, 0.5, 0.7])
      for (const y of [-0.45, 0, 0.45]) {
        const p = placeOnSheet(bend, WIDTH, x, y);
        for (const [dx, dy] of [
          [step, 0],
          [0, step],
          [step, step],
        ] as const)
          expect(distance(p, placeOnSheet(bend, WIDTH, x + dx, y + dy)) / Math.hypot(dx, dy)).toBeCloseTo(
            1,
            1,
          );
      }
  });
  it.each(bends)('stays bound to the spine and above the pages below: %o', (bend) => {
    for (let y = -0.5; y <= 0.5; y += 0.25) {
      const [x, height, z] = placeOnSheet(bend, WIDTH, 0, y);
      expect(Math.hypot(x, height - y, z)).toBeLessThan(1e-9);
      for (let at = 0; at <= WIDTH; at += 0.06)
        expect(placeOnSheet(bend, WIDTH, at, y)[2]).toBeGreaterThan(-1e-9);
    }
  });
  it('lies exactly where it is printed', () => {
    for (const s of [-1, 0, 0.3, 1]) {
      expect(placeOnSheet({ a: 0, b: 0, m: 0, s }, WIDTH, 0.4, 0.2)[0]).toBeCloseTo(0.4, 6);
      const [x, y, z] = placeOnSheet({ a: Math.PI, b: Math.PI, m: 0, s }, WIDTH, 0.4, 0.2);
      expect([x, y, z].map((value) => Math.round(value * 1e6) / 1e6 + 0)).toEqual([-0.4, 0.2, 0]);
    }
  });
});

const FRAME = 1 / 60;
/** Runs until everything lies still, and looks at every frame on the way. */
function rest(book: Leaves, look?: () => void): number {
  let frames = 0;
  while (book.step(FRAME)) {
    look?.();
    if (++frames > 600) throw new Error('It never comes to rest');
  }
  return frames * FRAME;
}
const shares = (book: Leaves): number[] => Array.from({ length: book.count }, (_, i) => book.share(i));
/** Neighbours never change places, not at the spine and not at the outer edge. */
function inOrder(book: Leaves): void {
  for (let i = 1; i < book.count; i++) {
    expect(book.share(i)).toBeLessThanOrEqual(book.share(i - 1) + 1e-6);
    if (i === 1) continue;
    expect(book.bend(i).a).toBeLessThanOrEqual(book.bend(i - 1).a + 1e-6);
    expect(book.bend(i).b).toBeLessThanOrEqual(book.bend(i - 1).b + 1e-6);
  }
}

describe('the book', () => {
  it('opens and lies still in about a second', () => {
    const book = new Leaves(5);
    book.open(0);
    expect(book.spread).toBe(0);
    const seconds = rest(book, () => inOrder(book));
    expect(seconds).toBeGreaterThan(0.5);
    expect(seconds).toBeLessThan(1.7);
    expect(shares(book)).toEqual([1, 1, 0, 0, 0, 0, 0]);
  });
  it('turns the next sheet while others are still in the air', () => {
    const book = new Leaves(5);
    book.open(0);
    rest(book);
    let most = 0;
    for (let i = 1; i < 5; i++) {
      book.open(i);
      for (let k = 0; k < 6; k++) {
        book.step(FRAME);
        inOrder(book);
        most = Math.max(most, shares(book).filter((share) => share > 0 && share < 1).length);
      }
    }
    expect(most).toBeGreaterThanOrEqual(3);
    rest(book, () => inOrder(book));
    expect(book.spread).toBe(4);
    expect(shares(book)).toEqual([1, 1, 1, 1, 1, 1, 0]);
  });
  it('changes its mind half way and closes from anywhere', () => {
    const book = new Leaves(5);
    book.open(4);
    for (let i = 0; i < 24; i++) book.step(FRAME);
    book.open(-1);
    rest(book, () => inOrder(book));
    expect(shares(book).every((share) => share === 0)).toBe(true);
    book.open(9);
    expect(book.spread).toBe(4);
  });
  it('follows the hand and falls to the nearer side', () => {
    const book = new Leaves(5);
    book.width = WIDTH;
    book.open(1);
    rest(book);
    for (const [to, spread] of [
      [0.5, 1],
      [-0.4, 2],
    ] as const) {
      expect(book.grab('right', 0.68, -0.4)).toBe(true);
      for (let i = 1; i <= 40; i++) {
        book.drag(0.68 + ((to - 0.68) * Math.min(i, 30)) / 30, -0.4, FRAME);
        book.step(FRAME);
        inOrder(book);
      }
      for (let i = 0; i < 30; i++) {
        book.drag(to, -0.4, FRAME);
        book.step(FRAME);
      }
      expect(book.intent).toBe(spread);
      expect(book.release()).toBe(spread);
      rest(book, () => inOrder(book));
    }
  });
  it('is turned by a short throw as well, but not when the hand has paused before letting go', () => {
    for (const [still, spread] of [
      [0.012, 0],
      [0.18, 1],
    ] as const) {
      const book = new Leaves(5);
      book.open(1);
      rest(book);
      book.grab('left', -0.7, 0);
      for (let i = 1; i <= 6; i++) {
        book.drag(-0.7 + i * 0.05, 0, FRAME);
        book.step(FRAME);
      }
      expect(book.release(still)).toBe(spread);
    }
  });
  it('has nothing to take hold of behind the first and the last page', () => {
    const book = new Leaves(2);
    expect(book.grab('right', 0.6, 0)).toBe(false);
    book.open(0);
    expect(book.grab('left', -0.6, 0)).toBe(false);
    book.open(1);
    expect(book.grab('right', 0.6, 0)).toBe(false);
  });
  it('lifts a corner without opening the page', () => {
    const book = new Leaves(3);
    book.open(0);
    rest(book);
    book.peek('right', 1);
    rest(book);
    const [x, , z] = placeOnSheet(book.bend(2), WIDTH, WIDTH, -0.5);
    expect(z).toBeGreaterThan(0.02);
    expect(x).toBeLessThan(WIDTH);
    expect(placeOnSheet(book.bend(2), WIDTH, WIDTH, 0.5)[2]).toBeCloseTo(0, 6);
    book.peek(null);
    rest(book);
    expect(book.bend(2).b).toBe(0);
  });
});
