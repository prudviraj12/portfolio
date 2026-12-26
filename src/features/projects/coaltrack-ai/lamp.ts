/** What the page tells the scene. The scene reads it on every frame. */
export const lamp: {
  /** The lamp looks at this element. Null leaves it to the pointer or the finger. */
  aim: Element | null;
  /** One entry per area, in the order of the mine. */
  zones: readonly { heat: number; selected: boolean }[];
} = { aim: null, zones: [] };
