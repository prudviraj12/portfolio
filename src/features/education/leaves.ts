import { clamp, damp, smoothstep, Spring } from '@/lib/math';
import { placeOnSheet, project, type Bend, type Eye } from './bend';

/** Share of a half turn that neighbouring sheets keep between them while both are in the air. */
const GAP = 0.085;
/** A sheet is driven a little further than flat, so that it lands instead of creeping up to the page below. */
const PRESS = 0.035;
const LID_GAP = 0.05;

export type Hand = 'right' | 'left';

interface Leaf {
  /** 0 lies on the right, 1 lies on the left. */
  readonly turn: Spring;
  /** How far the outer edge runs ahead of the spine, in radians. Negative when the air holds it back. */
  readonly lead: Spring;
  bite: number;
  skew: number;
  bend: Bend;
}

interface Hold {
  leaf: number;
  /** The side on which it was taken. */
  from: Hand;
  /** Where on the flat sheet the hand holds it. */
  x: number;
  y: number;
  /** Close to the spine there is nothing to pull at, so the sheet is held further out than the pointer is. */
  shift: number;
  /** Where the hand is now. */
  atX: number;
  atY: number;
  speed: number;
}

const between = (from: number, to: number, share: number): number => from + (to - from) * share;

/** The hand pulls the outer edge: it runs ahead, and the paper near the spine follows. */
function pulled(u: number, corner: number): { lead: number; bite: number; skew: number } {
  const early = 1 - smoothstep(0, 0.5, u);
  return {
    lead: between(0.42, 1.35, 1 - smoothstep(0.05, 0.8, u)),
    bite: 0.62 * Math.abs(corner) * early,
    skew: corner * between(0.16, 0.85, early),
  };
}

/** Let go: the sheet falls, and the air holds its outer edge back. */
function falling(u: number, corner: number): { lead: number; bite: number; skew: number } {
  const early = 1 - smoothstep(0, 0.42, u);
  return {
    lead: between(1.25, -0.8, smoothstep(0.02, 0.62, u)) * (1 - smoothstep(0.78, 1, u)),
    bite: 0.5 * early,
    skew: corner * between(0.2, 0.7, early),
  };
}

const bendOf = (turn: number, lead: number, bite: number, skew: number): Bend => ({
  a: clamp(Math.PI * turn - 0.38 * lead, 0, Math.PI),
  b: clamp(Math.PI * turn + 0.62 * lead, 0, Math.PI),
  m: bite,
  s: skew,
});

/**
 * The movable parts of the book: the front cover, the end paper behind it and one sheet per chapter.
 *
 * `turned` says how many of them should lie on the left. It can change at any moment, also while others are still in
 * the air: every sheet has a place of its own to go to, and neighbours only keep a little air between them. Nothing
 * waits in a queue.
 */
export class Leaves {
  private leaves: Leaf[] = [];
  private hold: Hold | null = null;
  private hover: { from: Hand; corner: number } | null = null;
  private corner = 1;
  turned = 0;
  /** Width of a page. The height is 1. */
  width = 0.72;
  eye: Eye = { x: 0, y: 0, distance: 5 };
  /** How far a sheet has to be pulled before it falls to the other side by itself. */
  enough = 0.5;
  /** Something moves. */
  busy = false;

  constructor(chapters: number) {
    this.reset(chapters);
  }

  /** The cover, the end paper and the chapters. */
  get count(): number {
    return this.leaves.length;
  }

  /** Chapter that is open, -1 while the book is closed. */
  get spread(): number {
    return this.turned - 2;
  }

  reset(chapters: number): void {
    this.leaves = Array.from({ length: chapters + 2 }, () => ({
      turn: new Spring(0, 6.4),
      lead: new Spring(0, 13, 0.72),
      bite: 0,
      skew: 0.2,
      bend: { a: 0, b: 0, m: 0, s: 0.2 },
    }));
    this.leaves[0]!.turn.stiffness = 5.4;
    this.turned = 0;
    this.hold = null;
    this.hover = null;
    this.busy = false;
  }

  /** Open the book at a chapter, or close it with -1. */
  open(spread: number): void {
    const turned = spread < 0 ? 0 : clamp(spread + 2, 0, this.count - 1);
    if (turned === this.turned && !this.hold) return;
    this.hold = null;
    this.hover = null;
    this.corner = 1;
    this.turned = turned;
    this.busy = true;
  }

  /** Lie down at once, for visitors who asked for calm. */
  settle(): void {
    this.hold = null;
    this.hover = null;
    this.leaves.forEach((leaf, i) => {
      leaf.turn.snap(i < this.turned ? 1 : 0);
      leaf.lead.snap(0);
      leaf.bite = 0;
    });
    this.pose();
    this.busy = false;
  }

  angle(i: number): number {
    return Math.PI * (this.leaves[i]?.turn.value ?? 0);
  }

  share(i: number): number {
    return this.leaves[i]?.turn.value ?? 0;
  }

  bend(i: number): Bend {
    return this.leaves[i]!.bend;
  }

  /** The sheet that would move, or null where the book ends. */
  private sheetOn(from: Hand): number | null {
    if (this.turned < 2) return null;
    const leaf = from === 'right' ? this.turned : this.turned - 1;
    return leaf >= 2 && leaf < this.count - 1 ? leaf : null;
  }

  /** The pointer is near an outer corner, or no longer. `corner` is 1 below and -1 above. */
  peek(from: Hand | null, corner = 1): void {
    if (this.hold) return;
    const next = from && this.sheetOn(from) !== null ? { from, corner } : null;
    if (next?.from === this.hover?.from && next?.corner === this.hover?.corner) return;
    this.hover = next;
    this.busy = true;
  }

  /** Take hold of the upper sheet on one side. Coordinates in page heights from the middle of the spine. */
  grab(from: Hand, x: number, y: number): boolean {
    const leaf = this.sheetOn(from);
    if (leaf === null) return false;
    const way = from === 'right' ? 1 : -1;
    const held = clamp(x * way, this.width * 0.5, this.width);
    this.hover = null;
    this.hold = {
      leaf,
      from,
      x: held,
      y: clamp(y, -0.5, 0.5),
      shift: held * way - x,
      atX: held * way,
      atY: y,
      speed: 0,
    };
    this.busy = true;
    return true;
  }

  /** `seconds` since the last call. */
  drag(x: number, y: number, seconds: number): void {
    const { hold } = this;
    if (!hold) return;
    const at = x + hold.shift;
    const speed = (at - hold.atX) / Math.max(seconds, 0.004);
    hold.speed += (speed - hold.speed) * (1 - Math.exp(-seconds / 0.045));
    hold.atX = at;
    hold.atY = y;
    this.busy = true;
  }

  /** What would be open if the visitor let go now. */
  get intent(): number {
    const { hold } = this;
    if (!hold) return this.spread;
    const far = this.reach(hold) - hold.speed * 0.2;
    const enough = hold.from === 'right' ? this.enough : 1 - this.enough;
    return (far > enough ? hold.leaf + 1 : hold.leaf) - 2;
  }

  /**
   * Let go. The sheet falls to the side it is closer to, or to the one it was thrown at. `still` is the time in seconds
   * since the last movement: a hand that has paused does not throw.
   */
  release(still = 0): number {
    const { hold } = this;
    if (!hold) return this.spread;
    hold.speed *= Math.exp(-still / 0.07);
    this.turned = this.intent + 2;
    this.corner = hold.y > 0.12 ? -1 : 1;
    this.hold = null;
    this.busy = true;
    return this.spread;
  }

  /** The side from which a sheet is being pulled, or null. */
  get held(): Hand | null {
    return this.hold?.from ?? null;
  }

  /** How far the sheet has to be turned so that the held place appears under the hand. */
  private reach(hold: Hold): number {
    const seen = (turn: number): number => {
      const { lead, bite, skew } = this.grip(hold, turn);
      const bend = bendOf(turn, lead, bite, skew);
      return project(placeOnSheet(bend, this.width, hold.x, hold.y), this.eye)[0];
    };
    /* While it rises towards the reader, paper first seems to grow. From its widest point on it only gets narrower. */
    const turned = hold.from === 'left';
    let [low, high] = [0, 1];
    for (let i = 1; i <= 6; i++) {
      const u = i * 0.03;
      if (!turned && seen(u) >= seen(low)) low = u;
      if (turned && seen(1 - u) <= seen(high)) high = 1 - u;
    }
    if (!turned && hold.atX >= seen(low)) return low * clamp((hold.x + 0.1 - hold.atX) / 0.1);
    if (turned && hold.atX <= seen(high)) return 1 - (1 - high) * clamp((hold.atX + hold.x + 0.1) / 0.1);
    for (let i = 0; i < 12; i++) {
      const middle = (low + high) / 2;
      if (seen(middle) > hold.atX) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  }

  private grip(hold: Hold, turn: number): { lead: number; bite: number; skew: number } {
    const right = hold.from === 'right';
    /* Pulling a corner up or down tilts the fold. */
    const corner = clamp(-hold.y * 2.1 - (hold.atY - hold.y) * 1.1, -1, 1);
    const shape = pulled(right ? turn : 1 - turn, corner);
    return right ? shape : { ...shape, lead: -shape.lead };
  }

  /** Move everything on. Returns false when it has come to rest. */
  step(dt: number): boolean {
    if (!this.busy) return false;
    const { hold, hover } = this;
    let busy = hold !== null;
    this.leaves.forEach((leaf, i) => {
      const { turn, lead } = leaf;
      const goal = i < this.turned ? 1 : 0;
      if (hold?.leaf === i) {
        const wanted = this.reach(hold);
        turn.stiffness = 38;
        turn.step(wanted, dt);
        const shape = this.grip(hold, turn.value);
        lead.step(shape.lead, dt);
        leaf.bite = damp(leaf.bite, shape.bite, 14, dt);
        leaf.skew = damp(leaf.skew, shape.skew, 14, dt);
        return;
      }
      turn.stiffness = i === 0 ? 5.4 : 6.4;
      const lifted = hover !== null && this.sheetOn(hover.from) === i && Math.abs(turn.value - goal) < 0.02;
      if (turn.value !== goal) {
        turn.step(goal === 1 ? 1 + PRESS : -PRESS, dt);
        if (goal === 1 ? turn.value >= 1 : turn.value <= 0) turn.snap(goal);
      } else turn.velocity = 0;
      if (i === 0) {
        busy ||= turn.value !== goal;
        return;
      }
      const flying = turn.value !== goal;
      if (lifted) {
        lead.step(goal === 0 ? 1.7 : -1.7, dt);
        leaf.bite = damp(leaf.bite, 0.86, 18, dt);
        leaf.skew = damp(leaf.skew, hover.corner, 18, dt);
        busy ||= Math.abs(lead.velocity) > 0.01 || Math.abs(leaf.skew - hover.corner) > 0.002;
      } else if (flying) {
        const u = goal === 1 ? turn.value : 1 - turn.value;
        const shape = falling(clamp(u), this.corner);
        lead.step(goal === 1 ? shape.lead : -shape.lead, dt);
        leaf.bite = damp(leaf.bite, shape.bite, 12, dt);
        leaf.skew = damp(leaf.skew, shape.skew, 9, dt);
        busy = true;
      } else {
        lead.step(0, dt);
        if (Math.abs(lead.value) < 0.004 && Math.abs(lead.velocity) < 0.05) lead.snap(0);
        else busy = true;
      }
    });
    this.separate();
    this.pose();
    this.busy = busy;
    return busy;
  }

  /** Neighbours in the air keep their order and a little distance. Whoever is behind gives way. */
  private separate(): void {
    const held = this.hold?.leaf ?? -1;
    const yields = (i: number): void => {
      const left = this.leaves[i]!.turn;
      const right = this.leaves[i + 1]!.turn;
      const middle = clamp((left.value + right.value) / 2);
      const gap = (i === 0 ? GAP + LID_GAP : GAP) * Math.sin(Math.PI * middle);
      if (left.value - right.value >= gap) return;
      /* To the left the lower number leads, to the right the higher one. */
      const follows = i + 1 === held ? false : i === held || i + 1 < this.turned;
      if (follows) {
        right.value = clamp(left.value - gap);
        right.velocity = Math.min(right.velocity, Math.max(left.velocity, 0));
      } else {
        left.value = clamp(right.value + gap);
        left.velocity = Math.max(left.velocity, Math.min(right.velocity, 0));
      }
    };
    for (let i = 0; i < this.count - 1; i++) yields(i);
    for (let i = this.count - 2; i >= 0; i--) yields(i);
  }

  private pose(): void {
    const lid = this.angle(0);
    const sheets = this.leaves.slice(1);
    for (const leaf of sheets) {
      leaf.bend = bendOf(leaf.turn.value, leaf.lead.value, leaf.bite, leaf.skew);
      if (lid === Math.PI) continue;
      /* Under the cover there is only as much room as it leaves. */
      const room = Math.max(lid - 0.03, 0);
      leaf.bend.a = Math.min(leaf.bend.a, room);
      leaf.bend.b = Math.min(leaf.bend.b, room);
    }
    const air = (front: Bend, own: Bend): number => 0.05 * Math.sin((front.b + own.b) / 2);
    const goesLeft = (i: number): boolean =>
      i < this.turned || this.hold?.leaf === i - 1 || this.leaves[i - 1]!.turn.value === 1;
    /* Whoever follows to the left stays behind the sheet in front, whoever is pushed to the right carries it along. */
    for (let i = 2; i < this.count; i++) {
      if (!goesLeft(i)) continue;
      const [front, own] = [this.leaves[i - 1]!.bend, this.leaves[i]!.bend];
      own.b = Math.max(0, Math.min(own.b, front.b - air(front, own)));
    }
    for (let i = this.count - 1; i >= 2; i--) {
      if (goesLeft(i)) continue;
      const [front, own] = [this.leaves[i - 1]!.bend, this.leaves[i]!.bend];
      front.a = Math.max(front.a, own.a);
      front.b = Math.min(Math.PI, Math.max(front.b, own.b + air(front, own)));
    }
    /* In doubt the order counts more than the distance. */
    for (let i = 2; i < this.count; i++) {
      const [front, own] = [this.leaves[i - 1]!.bend, this.leaves[i]!.bend];
      own.a = Math.min(own.a, front.a);
      own.b = Math.min(own.b, front.b);
    }
  }
}
