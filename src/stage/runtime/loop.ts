import { gsap } from 'gsap';

type Frame = (time: number, dt: number) => void;

/**
 * One loop for everything that draws. It only runs a frame when somebody has a reason to:
 * a named continuous reason (`hold`), or a short burst after input (`poke`).
 */
class StageLoop {
  private readonly holds = new Set<string>();
  private readonly frames = new Set<Frame>();
  private pokedUntil = 0;
  private last = 0;
  private running = false;
  private covered = false;
  /** Frames faster than this are skipped, so very fast displays stay within the rendering budget. */
  minInterval = 1000 / 144;
  rendered = 0;

  start(): void {
    if (this.running) return;
    this.running = true;
    gsap.ticker.add(this.tick);
  }

  stop(): void {
    this.running = false;
    gsap.ticker.remove(this.tick);
  }

  add(frame: Frame): () => void {
    this.frames.add(frame);
    this.poke();
    return () => this.frames.delete(frame);
  }

  /** Keep rendering while `on` is true for this reason. */
  hold(reason: string, on: boolean): void {
    if (this.holds.has(reason) === on) return;
    if (on) this.holds.add(reason);
    else this.holds.delete(reason);
    this.poke();
  }

  /** Render for a little while, enough for springs to settle. */
  poke(ms = 900): void {
    this.pokedUntil = Math.max(this.pokedUntil, performance.now() + ms);
  }

  /** Opaque page content is hiding the whole canvas. */
  setCovered(covered: boolean): void {
    if (this.covered && !covered) this.poke();
    this.covered = covered;
  }

  get active(): boolean {
    return !document.hidden && !this.covered && (this.holds.size > 0 || performance.now() < this.pokedUntil);
  }

  get reasons(): string[] {
    return [...this.holds];
  }

  private readonly tick = (): void => {
    if (!this.active) {
      this.last = 0;
      return;
    }
    const now = performance.now();
    if (this.last !== 0 && now - this.last < this.minInterval - 1.5) return;
    const dt = this.last === 0 ? 1 / 60 : Math.min((now - this.last) / 1000, 1 / 15);
    this.last = now;
    this.rendered++;
    for (const frame of this.frames) frame(now / 1000, dt);
  };
}

export const stageLoop = new StageLoop();
