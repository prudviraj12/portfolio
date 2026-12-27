import { stageLoop } from '@/stage/hooks';
import { URGENT, WAITING } from './simulation';

/** A line the page has laid out. Points and heights are relative to the element `from`. */
export interface Drawn {
  from: HTMLElement;
  points: readonly number[];
  when: readonly number[];
}

/**
 * What the page tells its scene besides scroll positions. Written by the page, read once per frame, never by React.
 * `changed` counts up whenever a line has to be built again.
 */
export const signals = {
  changed: 0,
  /** The element that holds the whole page. The scene marks it as soon as it can stand in for the drawings. */
  root: null as HTMLElement | null,
  /** Middle of the heart, or of the drop it became, in the window. `home` is where it beats at the start. */
  heart: { x: 0, y: 0, home: 0, small: 0 },
  /** The line through the page, and how far the page has scrolled when the waiting line lets go of the window. */
  route: null as Drawn | null,
  release: 0,
  /** The last beat, under which the lessons stand. */
  last: null as Drawn | null,
  /** Blocks of text that stand directly in the hall. */
  copy: new Set<HTMLElement>(),
  /** The way of the urgent person to the front, and how much of it is done. */
  trail: null as Drawn | null,
  jump: 0,
  /** The waiting line in the opening. */
  queue: {
    from: null as HTMLElement | null,
    /** Whether the lamps are on, so that there is something to see. */
    lit: 0,
    size: 15,
    at: WAITING.map(() => 0),
    shown: WAITING.map((_, i): number => (i === URGENT ? 0 : 1)),
  },
  /** The three visits and the ways around the model. */
  rail: {
    from: null as HTMLElement | null,
    x: 0,
    stops: [] as number[],
    ways: [] as { kind: 'critical' | 'unclear'; line: Drawn; total: number }[],
    /** Position of each travelling visit: x, y and how much of its way is done. */
    visits: {
      clear: [0, 0, 0],
      unclear: [0, 0, 0],
      critical: [0, 0, 0],
    } as Record<'clear' | 'unclear' | 'critical', [number, number, number]>,
  },
  /** The pulse of the visit that is open at the desk. Null when nobody recorded one: then nothing beats. */
  desk: { pulse: null as number | null, alert: false, asked: 0 },
};

/** Long enough to feel somebody's pulse, short enough to read in peace afterwards. */
export const PULSE_SECONDS = 9;

export function feelPulse(pulse: number | null, alert: boolean): void {
  signals.desk.pulse = pulse;
  signals.desk.alert = alert;
  signals.desk.asked++;
  stageLoop.poke(pulse === null ? 900 : PULSE_SECONDS * 1000);
}
