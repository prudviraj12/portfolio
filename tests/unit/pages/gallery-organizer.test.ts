import { describe, expect, it } from 'vitest';
import { between, mixedLayout, sortedLayout } from '@/features/projects/gallery-organizer/layout';
import {
  check,
  contents,
  copyAgain,
  damage,
  doubts,
  EMPTY,
  expected,
  readBack,
  send,
  undo,
  verified,
  waiting,
  type Library,
} from '@/features/projects/gallery-organizer/library';
import { SAMPLE_PHOTOS } from '@/features/projects/gallery-organizer/photos';

const sorted = (): Library =>
  SAMPLE_PHOTOS.reduce(
    (library, photo) => send(library, photo.id, photo.kind === 'study' ? 'archive' : 'memories'),
    EMPTY,
  );

describe('sorting', () => {
  it('starts with all ten pictures waiting, in camera roll order', () => {
    expect(waiting(EMPTY).map((photo) => photo.id)).toEqual(SAMPLE_PHOTOS.map((photo) => photo.id));
  });

  it('separates five documents from five memories', () => {
    const library = sorted();
    expect(waiting(library)).toEqual([]);
    expect(contents(library, 'archive')).toHaveLength(5);
    expect(contents(library, 'memories')).toHaveLength(5);
    expect(doubts(library, 'archive')).toEqual([]);
  });

  it('walks back through every decision', () => {
    let library = sorted();
    for (let i = 0; i < SAMPLE_PHOTOS.length; i++) library = undo(library);
    expect(library.decisions).toEqual([]);
    expect(undo(library)).toBe(library);
  });

  it('moves a picture that is already sorted, and can undo that too', () => {
    const wrong = send(EMPTY, 'cake', 'archive');
    expect(doubts(wrong, 'archive').map((photo) => photo.id)).toEqual(['cake']);
    const right = send(wrong, 'cake', 'memories');
    expect(contents(right, 'memories').map((photo) => photo.id)).toEqual(['cake']);
    expect(contents(undo(right), 'archive').map((photo) => photo.id)).toEqual(['cake']);
  });

  it('ignores unknown pictures and moves that change nothing', () => {
    const once = send(EMPTY, 'notes', 'archive');
    expect(send(once, 'notes', 'archive')).toBe(once);
    expect(send(once, 'someone-elses-photo', 'archive')).toBe(once);
  });
});

describe('checking the archive', () => {
  const checkAll = (library: Library): Library =>
    contents(library, 'archive').reduce((state, photo) => check(state, photo.id), library);

  it('trusts the archive only after every file matched', () => {
    const library = sorted();
    expect(verified(library)).toBe(false);
    expect(verified(check(library, 'notes'))).toBe(false);
    expect(verified(checkAll(library))).toBe(true);
    expect(verified(EMPTY)).toBe(false);
  });

  it('notices a damaged copy and repairs it from the original', () => {
    const damaged = damage(sorted(), 'notes');
    expect(readBack(damaged, 'notes')).not.toBe(expected('notes'));
    const found = checkAll(damaged);
    expect(found.checks.notes).toBe('damaged');
    expect(verified(found)).toBe(false);
    expect(verified(copyAgain(found, 'notes'))).toBe(true);
  });

  it('never damages a picture outside the archive', () => {
    const library = sorted();
    expect(damage(library, 'cake')).toBe(library);
  });

  it('forgets old results as soon as the archive changes', () => {
    const library = send(checkAll(sorted()), 'cake', 'archive');
    expect(library.checks).toEqual({});
    expect(verified(library)).toBe(false);
  });
});

describe('layouts', () => {
  it.each([
    [1300, 460],
    [362, 560],
    [690, 600],
  ])('keep every picture inside %i by %i, before and after', (width, height) => {
    for (const boxes of [mixedLayout(width, height, 10), sortedLayout(width, height, 10, 34).boxes]) {
      expect(boxes.size).toBe(SAMPLE_PHOTOS.length);
      for (const box of boxes.values()) {
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width + 0.01);
        expect(box.y + box.height).toBeLessThanOrEqual(height + 0.01);
      }
    }
  });

  it('are exact at both ends of the slider for every picture', () => {
    const from = { x: 0, y: 0, width: 10, height: 10 };
    const to = { x: 100, y: 50, width: 40, height: 30 };
    for (let i = 0; i < 10; i++) {
      expect(between(from, to, 0, i, 10)).toEqual(from);
      expect(between(from, to, 1, i, 10)).toEqual(to);
    }
  });
});
