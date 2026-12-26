import type { Severity } from './risk';

/** What the page tells the scene. The scene reads it on every frame. */
export const lamp: {
  /** The lamp looks at this element. Null leaves it to the pointer or the finger. */
  aim: Element | null;
  /** One entry per area, in the order of the mine. Values from 0 to 1. */
  zones: readonly { heat: number; dust: number; selected: boolean }[];
  /** All lamps of the drift show this level. Null leaves them to the readings. */
  signal: Severity | null;
} = { aim: null, zones: [], signal: null };
