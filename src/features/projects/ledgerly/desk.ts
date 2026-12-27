/**
 * What the visitor is doing with the claims right now. The page writes it, the scene reads it every frame, so the
 * hall answers without React having to draw anything.
 */
export const desk = {
  /** Position of the chosen claim among the samples. */
  chosen: 0,
  hover: -1,
  pressed: -1,
  /** How far the chosen claim has come, 0 to 1. */
  level: 0,
  /** The analysis asked for a review. */
  review: false,
  reading: false,
  /** Counts everything that happened, so that a wave of light can run through the hall. */
  events: 0,
  refused: false,
  /** How far each line of the record has been written, 0 to 1. */
  drawn: [] as number[],
  /** How the coin leans while it rolls along the lines of the record. */
  roll: [0.02, 0.16, 0] as [number, number, number],
};

/** The pointer came to a claim, or pressed it. -1 means none. */
export function touchClaim(part: 'hover' | 'pressed', index: number): void {
  desk[part] = index;
}
