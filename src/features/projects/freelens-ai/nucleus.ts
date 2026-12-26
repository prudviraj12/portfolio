/** What the middle of the workspace is doing. Written by the page, read by the scene on every frame. */
export type Act = 'rest' | 'recall' | 'reflect' | 'retain';

export const nucleus: { act: Act; since: number } = { act: 'rest', since: 0 };

/** One phase of light: out to the memories, or back to the middle. */
export const PHASE = 850;

export function perform(act: Act): void {
  nucleus.act = act;
  nucleus.since = performance.now();
}

/** The step of the drawing that is shown: question, membership, recall, reflect, answer. */
export const cut = { step: 0 };
