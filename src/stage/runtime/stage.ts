import { gsap } from 'gsap';
import type { ShapeId } from '../metal/glsl/shapes';
import type { MetalDirector } from '../metal/MetalDirector';
import { setStage, stageState } from '../store';
import { STAGE_THEMES, type RouteKey } from '../themes';
import { activeAnchor, type AnchorOptions } from './anchors';
import { stageLoop } from './loop';

/** Timings of a route change, in seconds. Tuned by eye; the sum stays between 650 and 950 ms. */
export const TIMING = {
  preview: 0.32,
  depart: 0.24,
  arrive: 0.58,
  morphOnTravel: 0.4,
} as const;

/** Which silhouette, and whose light it stands in. */
interface Form {
  theme: RouteKey;
  shape: ShapeId;
}

const formOf = (key: RouteKey): Form => ({ theme: key, shape: STAGE_THEMES[key].shape });
const wantedBy = (anchor: AnchorOptions): Form => ({
  theme: anchor.theme,
  shape: anchor.shape ?? STAGE_THEMES[anchor.theme].shape,
});

/**
 * Commands for the stage. Every method sets a target and returns immediately, so calls can arrive in
 * any order: hover, click, click again, back. The newest instruction always wins.
 */
class Stage {
  director: MetalDirector | null = null;
  /** 0 at rest, 1 in the middle of passing through the metal. */
  readonly travel = { value: 0 };
  /**
   * Set by scenes, which may mount before the metal exists. `pulse` adds to the swell, for example a heartbeat.
   * `dissolve` says how much of the skin is gone, 0 to 1, when that follows scrolling.
   */
  pulse: ((time: number) => number) | null = null;
  dissolve: (() => number) | null = null;
  /** What the part of the page that owns the metal asked for. */
  private anchored: Form | null = null;

  attach(director: MetalDirector): void {
    this.director = director;
  }

  detach(): void {
    this.director = null;
  }

  private show(form: Form, seconds: number): void {
    const { director } = this;
    if (!director) return;
    director.setTheme(form.theme);
    director.morphTo(form.shape, seconds);
    stageLoop.poke(1600);
  }

  /**
   * Called every frame with the anchor that owns the metal. When the visitor scrolls from one anchor to
   * the next, or an anchor changes its mind, the metal takes the new form.
   */
  follow(anchor: AnchorOptions | null): void {
    if (!anchor) return;
    const form = wantedBy(anchor);
    if (this.anchored?.theme === form.theme && this.anchored.shape === form.shape) return;
    this.anchored = form;
    const { preview, phase, intro } = stageState();
    if (!preview && phase !== 'departing' && intro !== 'playing') this.show(form, TIMING.preview);
  }

  /** Hover or keyboard focus on a destination. Pass null to let go. */
  preview(key: RouteKey | null): void {
    const state = stageState();
    if (state.preview === key || state.phase === 'departing') return;
    if (state.intro === 'playing') this.skipIntro();
    setStage({ preview: key });
    this.show(key ? formOf(key) : this.resting(), TIMING.preview);
  }

  /** The visitor asked for another page. */
  depart(key: RouteKey): void {
    if (stageState().intro === 'playing') this.skipIntro();
    this.director?.setPresence(true, 'cut');
    /* Scenes listen for this and may hand their own object back to the metal before it changes form. */
    setStage({ destination: key, phase: 'departing', preview: null });
    this.director?.press();
    this.show(formOf(key), TIMING.morphOnTravel);
    if (stageState().motion === 'reduced') return;
    gsap.to(this.travel, { value: 1, duration: TIMING.depart + 0.06, ease: 'power2.in', overwrite: true });
  }

  /** The requested page, or one reached through browser history, is in the document. */
  arrive(key: RouteKey): void {
    setStage({
      route: key,
      cameFrom: stageState().route,
      destination: null,
      phase: 'arriving',
      preview: null,
    });
    this.director?.setPresence(true, 'cut');
    this.anchored = null;
    this.show(this.resting(), TIMING.morphOnTravel);
    gsap.to(this.travel, {
      value: 0,
      duration: stageState().motion === 'reduced' ? 0 : TIMING.arrive,
      ease: 'power3.out',
      overwrite: true,
      onUpdate: () => stageLoop.poke(200),
      onComplete: () => {
        if (stageState().phase === 'arriving') setStage({ phase: 'idle' });
      },
    });
  }

  /** Navigation was abandoned before it finished. */
  cancel(): void {
    setStage({ destination: null, phase: 'idle' });
    this.show(this.resting(), TIMING.preview);
    gsap.to(this.travel, { value: 0, duration: 0.3, ease: 'power2.out', overwrite: true });
  }

  /** Grow the metal out of a droplet at the active anchor. */
  emerge(key: RouteKey, seconds = 0.62): void {
    const { director } = this;
    this.anchored = formOf(key);
    if (!director) return;
    director.setTheme(key);
    director.place('drop', director.calm ? 'place' : 'grow');
    director.setPresence(true, 'cut');
    director.morphTo(STAGE_THEMES[key].shape, seconds);
    stageLoop.poke(1600);
  }

  /** The form this page wants when nothing is being previewed. */
  resting(): Form {
    if (!this.anchored) {
      const active = activeAnchor(window.innerWidth, window.innerHeight);
      this.anchored = active ? wantedBy(active.anchor) : null;
    }
    return this.anchored ?? formOf(stageState().route);
  }

  private introTimeline: gsap.core.Timeline | null = null;

  /** First visit: droplet, monogram, sculpture. 2.4 seconds, interruptible at any point. */
  playIntro(): void {
    const { director } = this;
    if (!director) return;
    setStage({ intro: 'playing' });
    stageLoop.hold('intro', true);
    this.introTimeline = gsap
      .timeline({ onComplete: () => this.finishIntro() })
      .call(() => director.morphTo('pr', 0.8), undefined, 0.22)
      .call(() => director.ripple(), undefined, 1.02)
      .call(() => director.morphTo('idle', 0.95), undefined, 1.42)
      .to({}, { duration: 0.01 }, 2.4);
  }

  skipIntro(): void {
    if (stageState().intro !== 'playing') return;
    this.introTimeline?.kill();
    this.introTimeline = null;
    this.director?.morphTo(this.resting().shape, 0.38);
    this.finishIntro();
  }

  private finishIntro(): void {
    this.introTimeline = null;
    stageLoop.hold('intro', false);
    setStage({ intro: 'done' });
    rememberIntro();
  }

  press(): void {
    this.director?.press();
    stageLoop.poke();
  }

  /** Take hold of the metal, turn it, and let go. See `grab` on `StageAnchor`. */
  hold(on: boolean): void {
    this.director?.hold(on);
    stageLoop.touch(2600);
  }

  turn(dx: number, dy: number, seconds: number): void {
    this.director?.turn(dx, dy, seconds);
    stageLoop.touch(2600);
  }

  split(): void {
    this.director?.split();
    stageLoop.touch(2600);
  }

  ripple(): void {
    this.director?.ripple();
    stageLoop.poke(2200);
  }
}

const INTRO_KEY = 'pr:intro';

export function introSeen(): boolean {
  try {
    return window.localStorage.getItem(INTRO_KEY) === 'seen';
  } catch {
    return true;
  }
}

export function rememberIntro(): void {
  try {
    window.localStorage.setItem(INTRO_KEY, 'seen');
  } catch {
    /* Without storage the intro is treated as seen, so it never repeats. */
  }
}

export const stage = new Stage();
