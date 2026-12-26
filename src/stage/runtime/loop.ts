import { damp } from '@/lib/math';

type Frame = (time: number, dt: number) => void;

/** Without a sign of the visitor for this long, everything that moves by itself comes to rest. */
const REST_AFTER = 40_000;
/** The one reason that may be drawn at a calmer pace. */
export const SWAY = 'metal';

/**
 * One loop for everything that draws, and the only one: `requestAnimationFrame` is asked for while somebody has a
 * reason to draw and not a moment longer. A page at rest therefore costs nothing at all.
 *
 * Reasons are either named and continuous (`hold`), or a short burst after input (`poke`). Continuous motion slows
 * down and stops when the visitor has been away for a while, and picks up again where it was.
 */
class StageLoop {
  private readonly holds = new Set<string>();
  private readonly frames = new Set<Frame>();
  private pokedUntil = 0;
  private last = 0;
  private request = 0;
  private running = false;
  private covered = false;
  private touchedAt = 0;
  /** Seconds of motion so far. Stands still while the stage sleeps, so nothing jumps when it wakes up. */
  private clock = 0;
  /** 1 while the visitor is around, eases to 0 when they are not. */
  life = 1;
  /** Shortest time between two frames while something is going on, and while the metal merely sways. */
  pace = { busy: 1000 / 76, calm: 1000 / 62 };
  /** Whether this frame is part of something that is going on. */
  busy = false;
  rendered = 0;

  start(): void {
    if (this.running) return;
    this.running = true;
    this.touchedAt = performance.now();
    document.addEventListener('visibilitychange', this.schedule);
    this.schedule();
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.request);
    this.request = 0;
    this.last = 0;
    document.removeEventListener('visibilitychange', this.schedule);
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
    this.schedule();
  }

  /** The visitor did something. Wakes whatever had come to rest. */
  touch(ms = 900): void {
    this.touchedAt = performance.now();
    this.poke(ms);
  }

  /** Opaque page content is hiding the whole canvas. */
  setCovered(covered: boolean): void {
    if (this.covered === covered) return;
    this.covered = covered;
    if (!covered) this.poke();
  }

  get active(): boolean {
    if (!this.running || this.covered || document.hidden) return false;
    return performance.now() < this.pokedUntil || (this.holds.size > 0 && !this.resting);
  }

  get reasons(): string[] {
    return [...this.holds];
  }

  private get resting(): boolean {
    return this.life < 0.004 && performance.now() - this.touchedAt > REST_AFTER;
  }

  private readonly schedule = (): void => {
    if (this.request || !this.active) return;
    this.request = requestAnimationFrame(this.tick);
  };

  private readonly tick = (): void => {
    this.request = 0;
    if (!this.active) {
      this.last = 0;
      return;
    }
    this.request = requestAnimationFrame(this.tick);
    const now = performance.now();
    this.busy = now < this.pokedUntil || this.holds.size > Number(this.holds.has(SWAY));
    const interval = this.busy ? this.pace.busy : this.pace.calm;
    if (this.last !== 0 && now - this.last < interval - 1.5) return;
    const dt = this.last === 0 ? 1 / 60 : Math.min((now - this.last) / 1000, 1 / 15);
    this.last = now;
    const present = now - this.touchedAt < REST_AFTER;
    this.life = present ? Math.min(1, damp(this.life, 1.02, 5, dt)) : damp(this.life, 0, 1.1, dt);
    this.clock += dt * this.life;
    this.rendered++;
    for (const frame of this.frames) frame(this.clock, dt);
  };
}

export const stageLoop = new StageLoop();
