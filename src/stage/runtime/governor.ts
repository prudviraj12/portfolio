import { setStage, stageState, type QualityTier } from '../store';

const TIERS: QualityTier[] = ['low', 'medium', 'high'];
const WINDOW = 48;

/**
 * Chooses resolution and detail from measured frame time, not from guesses about the device.
 * Resolution moves first because it is invisible in motion; the tier only changes when that is spent.
 */
export class QualityGovernor {
  private samples: number[] = [];
  private cooldown = 90;
  private raises = 0;
  scale = 1;
  median = 0;

  constructor(private readonly apply: (scale: number) => void) {}

  /** `interval` is the time between two rendered frames while the loop was running continuously. */
  sample(interval: number): void {
    if (interval <= 0 || interval > 250) return;
    if (this.cooldown > 0) {
      this.cooldown--;
      return;
    }
    this.samples.push(interval);
    if (this.samples.length < WINDOW) return;
    const sorted = [...this.samples].sort((a, b) => a - b);
    this.samples = [];
    this.median = sorted[Math.floor(sorted.length / 2)]!;
    const slow = sorted[Math.floor(sorted.length * 0.85)]!;
    const tier = stageState().tier;
    const index = TIERS.indexOf(tier);

    if (this.median > 21 || slow > 34) {
      if (this.scale > 0.72) this.change(Math.max(0.7, this.scale - (this.median > 30 ? 0.22 : 0.12)));
      else if (index > 0) {
        this.scale = 0.9;
        this.apply(this.scale);
        setStage({ tier: TIERS[index - 1]! });
        this.cooldown = 160;
      }
    } else if (this.median < 15.5 && slow < 19 && this.raises < 3) {
      if (this.scale < 1) {
        this.raises++;
        this.change(Math.min(1, this.scale + 0.12));
      }
    }
  }

  private change(scale: number): void {
    this.scale = scale;
    this.cooldown = 70;
    this.apply(scale);
  }

  /** Ignore the next frames, for example while shaders compile during a route change. */
  forgive(frames = 60): void {
    this.samples = [];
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
