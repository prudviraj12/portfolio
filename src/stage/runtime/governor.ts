import type { QualityTier } from '../store';

const TIERS: QualityTier[] = ['low', 'medium', 'high'];
/** Frames in one judgement, about two thirds of a second. */
const WINDOW = 44;
/** Resolutions relative to the full one of a tier. The last one is only used before giving up detail. */
const LADDER = [1, 0.9, 0.8, 0.7] as const;
const FIRST_WAIT = 6_000;
const LONGEST_WAIT = 90_000;

export interface Quality {
  /** Share of the full resolution. */
  scale: number;
  tier: QualityTier;
}

interface Level {
  /** Position in the ladder. */
  step: number;
  tier: number;
  /** Not before this moment may the quality go up again. */
  raiseAt: number;
  /** Time to wait after the next failed attempt. Doubles, so quality never flickers. */
  wait: number;
  /** When it last went up. A drop soon after that means the attempt failed. */
  raisedAt: number;
}

/**
 * Chooses resolution and detail from measured frame time, not from guesses about the device.
 *
 * Two rules keep it honest. Whatever is taken away is given back: after a while of easy frames the next step up is
 * tried, and only a failed attempt makes it wait longer. And every place has a level of its own, so one demanding page
 * never lowers the quality of the others.
 */
export class QualityGovernor {
  private samples: number[] = [];
  private cooldown = 90;
  private easy = 0;
  private place = '';
  private readonly levels = new Map<string, Level>();
  median = 0;

  constructor(
    private readonly start: QualityTier,
    private readonly apply: (quality: Quality) => void,
    private readonly clock: () => number = () => performance.now(),
  ) {}

  private get level(): Level {
    let level = this.levels.get(this.place);
    if (!level) {
      level = { step: 0, tier: TIERS.indexOf(this.start), raiseAt: 0, wait: FIRST_WAIT, raisedAt: -Infinity };
      this.levels.set(this.place, level);
    }
    return level;
  }

  get quality(): Quality {
    const { step, tier } = this.level;
    return { scale: LADDER[step]!, tier: TIERS[tier]! };
  }

  /** The visitor went somewhere else. */
  enter(place: string): void {
    if (place === this.place) return;
    const before = this.quality;
    this.place = place;
    /* A second visit is a fair chance: machines get busy and calm down again. */
    this.level.raiseAt = Math.min(this.level.raiseAt, this.clock() + FIRST_WAIT);
    this.forgive(70);
    const now = this.quality;
    if (before.scale !== now.scale || before.tier !== now.tier) this.apply(now);
  }

  /** `interval` is the time between two rendered frames while the loop was running continuously. */
  sample(interval: number): void {
    if (interval <= 0 || interval > 250) return;
    if (this.cooldown > 0) {
      this.cooldown--;
      return;
    }
    this.samples.push(interval);
    if (this.samples.length < WINDOW) return;
    const sorted = this.samples.sort((a, b) => a - b);
    this.samples = [];
    this.median = sorted[Math.floor(sorted.length / 2)]!;
    const slow = sorted[Math.floor(sorted.length * 0.85)]!;

    if (this.median > 20 || slow > 32) {
      this.easy = 0;
      this.lower(this.median > 30);
    } else if (this.median < 17.4 && slow < 21) {
      this.easy++;
      if (this.easy >= 3) this.raise();
    } else this.easy = 0;
  }

  private lower(fast: boolean): void {
    const { level } = this;
    const now = this.clock();
    level.wait = now - level.raisedAt < 12_000 ? Math.min(level.wait * 2, LONGEST_WAIT) : FIRST_WAIT;
    level.raiseAt = now + level.wait;
    if (level.step < LADDER.length - 1) level.step = Math.min(LADDER.length - 1, level.step + (fast ? 2 : 1));
    else if (level.tier > 0) {
      level.tier--;
      level.step = 1;
    } else return;
    this.changed();
  }

  private raise(): void {
    const { level } = this;
    const now = this.clock();
    if (now < level.raiseAt) return;
    if (level.step > 0) level.step--;
    else if (level.tier < TIERS.indexOf(this.start)) {
      level.tier++;
      level.step = 2;
    } else return;
    level.raisedAt = now;
    level.raiseAt = now + FIRST_WAIT / 2;
    this.changed();
  }

  private changed(): void {
    this.easy = 0;
    this.cooldown = 30;
    this.apply(this.quality);
  }

  /** Ignore the next frames, for example while shaders compile during a route change. */
  forgive(frames = 60): void {
    this.samples = [];
    this.easy = 0;
    this.cooldown = Math.max(this.cooldown, frames);
  }
}

const CAP: Record<QualityTier, { fine: number; coarse: number }> = {
  high: { fine: 1.75, coarse: 2 },
  medium: { fine: 1.35, coarse: 1.5 },
  low: { fine: 1, coarse: 1.15 },
};

/**
 * Drawing buffer pixels per CSS pixel. Mirror-polished metal shows every pixel edge, so capable machines
 * with an ordinary 1x screen draw at 1.5x and let the browser scale it down.
 */
export function pixelRatio(tier: QualityTier, coarse: boolean): number {
  const cap = coarse ? CAP[tier].coarse : CAP[tier].fine;
  const floor = tier === 'high' ? 1.5 : 0.5;
  return Math.min(Math.max(window.devicePixelRatio, floor), cap);
}

/** Starting point only. The governor corrects it within a second or two. */
export function guessTier(rendererName: string, coarse: boolean): QualityTier {
  const name = rendererName.toLowerCase();
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const cores = navigator.hardwareConcurrency || 4;
  if (memory <= 3 || cores <= 3) return 'low';
  if (coarse) return memory >= 6 && cores >= 8 ? 'medium' : 'low';
  if (/(intel|uhd|iris|mali|adreno [1-5]|powervr|llvmpipe|swiftshader)/.test(name)) return 'medium';
  return 'high';
}
