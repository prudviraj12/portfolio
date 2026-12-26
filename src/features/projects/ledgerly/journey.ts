import { lerp, smoothstep } from '@/lib/math';

/**
 * The whole page is one ledger as large as a hall, with piles of receipts standing on it like the bars of a chart.
 * The visitor looks across it first, then straight down on it while a receipt is read, and rises again afterwards.
 * No React and no DOM in here, so the way through the hall can be tested on its own.
 */
export interface View {
  /** Degrees below the horizontal. 90 looks straight down. */
  pitch: number;
  /** Height of the eye above the ledger. */
  height: number;
  /** How far the eye stands behind the place that the page has reached. */
  back: number;
  /** Height of the piles, 0 to 1. */
  grow: number;
  /** Strength of the light at the end of the hall, 0 to 1. */
  beam: number;
  /** 1 where the paper lies on the ledger, 0 where it hangs in the air. */
  desk: number;
}

export const VIEWS = {
  open: { pitch: -4.5, height: 2.25, back: 9, grow: 0.62, beam: 1, desk: 0 },
  read: { pitch: 90, height: 10, back: 0, grow: 0.34, beam: 0, desk: 1 },
  claim: { pitch: 35, height: 7.4, back: 10.2, grow: 0.8, beam: 0.55, desk: 0.25 },
  build: { pitch: 50, height: 11.5, back: 9.4, grow: 1, beam: 0.7, desk: 0 },
  entries: { pitch: -5, height: 2.5, back: 9, grow: 1, beam: 0.9, desk: 0 },
  end: { pitch: -5.5, height: 2.3, back: 9, grow: 0, beam: 0.5, desk: 0 },
} as const satisfies Record<string, View>;

/** Upper edges of the sections in CSS pixels from the top of the page. */
export interface Landmarks {
  claim: number;
  build: number;
  entries: number;
  end: number;
}

const between = (a: View, b: View, amount: number): View => ({
  pitch: lerp(a.pitch, b.pitch, amount),
  height: lerp(a.height, b.height, amount),
  back: lerp(a.back, b.back, amount),
  grow: lerp(a.grow, b.grow, amount),
  beam: lerp(a.beam, b.beam, amount),
  desk: lerp(a.desk, b.desk, amount),
});

/** Where the visitor stands and what they look at after scrolling this far. */
export function viewAt(scroll: number, height: number, marks: Landmarks): View {
  const turn = (from: number, to: number): number => smoothstep(from, to, scroll);
  let view: View = VIEWS.open;
  view = between(view, VIEWS.read, turn(height * 0.18, height * 1.02));
  view = between(view, VIEWS.claim, turn(marks.claim - height * 0.62, marks.claim + height * 0.05));
  view = between(view, VIEWS.build, turn(marks.build - height * 0.85, marks.build - height * 0.05));
  view = between(view, VIEWS.entries, turn(marks.entries - height * 0.85, marks.entries - height * 0.1));
  return between(view, VIEWS.end, turn(marks.end - height * 0.95, marks.end - height * 0.32));
}

/** Focal length of the eye. */
export const FOCUS = 2.9;
/** Ledger units per CSS pixel when looking straight down. The ledger then moves exactly with the page. */
export const unitsPerScroll = (height: number): number => (2 * VIEWS.read.height) / (FOCUS * height);
