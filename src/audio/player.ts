import { onPreferences, getPreferences } from '@/lib/preferences';
import { stageState, useStage } from '@/stage/store';
import type { SoundEngine } from './engine';
import type { Cue } from './score';

/**
 * Decides when there is sound. Silence is the default and nothing is downloaded or created before the visitor
 * has switched sound on. On a later visit the stored choice still waits for the first press, as browsers require.
 */
let engine: SoundEngine | null = null;
let context: AudioContext | null = null;
let starting: Promise<void> | null = null;
let timer: number | undefined;
let sleep: number | undefined;
let playing = false;
let lastCue = 0;

const wanted = (): boolean => getPreferences().sound === 'on' && !document.hidden;

async function start(): Promise<void> {
  if (!engine) {
    const { SoundEngine } = await import('./engine');
    context = new AudioContext({ latencyHint: 'interactive' });
    engine = new SoundEngine(context);
  }
  window.clearTimeout(sleep);
  await context!.resume();
  if (!wanted()) return rest();
  const { destination, route } = stageState();
  engine.goTo(destination ?? route);
  engine.fadeIn();
  playing = true;
  window.clearInterval(timer);
  const plan = (): void => engine?.plan(performance.now() / 1000);
  plan();
  timer = window.setInterval(plan, 400);
}

function rest(seconds = 0.5): void {
  if (!engine || !context || !playing) return;
  playing = false;
  window.clearInterval(timer);
  engine.fadeOut(seconds);
  window.clearTimeout(sleep);
  sleep = window.setTimeout(() => void context?.suspend(), seconds * 1000 + 120);
}

function sync(): void {
  if (wanted()) {
    /* Without a press the browser would refuse, and warn about it. */
    if (playing || !navigator.userActivation?.hasBeenActive) return;
    starting ??= start()
      .catch(() => {})
      .finally(() => {
        starting = null;
      });
  } else rest();
}

/** Called once by the site frame. Returns a function that stops everything. */
export function watchSound(): () => void {
  const releasePreferences = onPreferences(sync);
  const releaseStage = useStage.subscribe((state, previous) => {
    if (!engine || !wanted()) return;
    if (state.preview && state.preview !== previous.preview) playCue('preview', state.preview);
    if (state.phase !== previous.phase) {
      if (state.phase === 'departing' && state.destination) {
        engine.goTo(state.destination);
        playCue('depart', state.destination);
      }
      if (state.phase === 'arriving') playCue('arrive', state.route);
    }
    if (state.route !== previous.route) engine.goTo(state.destination ?? state.route);
    if (previous.phase === 'departing' && state.phase === 'idle') engine.goTo(state.route);
  });
  const firstPress = (): void => sync();
  /* Buttons that say nothing themselves still answer. Runs after their own handlers. */
  const onClick = (event: MouseEvent): void => {
    const control =
      event.target instanceof Element
        ? event.target.closest('button, [role="radio"], [role="switch"], summary')
        : null;
    if (control && performance.now() - lastCue > 60) playCue('tick');
  };
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pointerup', firstPress, { passive: true });
  window.addEventListener('keyup', firstPress, { passive: true });
  window.addEventListener('pagehide', sync);
  window.addEventListener('click', onClick);
  sync();
  return () => {
    releasePreferences();
    releaseStage();
    document.removeEventListener('visibilitychange', sync);
    window.removeEventListener('pointerup', firstPress);
    window.removeEventListener('keyup', firstPress);
    window.removeEventListener('pagehide', sync);
    window.removeEventListener('click', onClick);
    rest(0.1);
  };
}

/** Play a short cue. Does nothing, at no cost, while sound is off. */
export function playCue(name: Cue, key = stageState().route): void {
  if (!engine || !playing || context?.state !== 'running') return;
  lastCue = performance.now();
  engine.cue(name, key);
}

/** For the developer overlay. */
export const soundStatus = (): string => (engine ? (context?.state ?? 'closed') : 'not loaded');
