import { stageLoop } from '@/stage/runtime/loop';
import { MOST_SHEETS } from './run';
import { DOCUMENTS, type Ink, type SampleDocument, type Status } from './order';

export type Art = `${SampleDocument['id']}-${Ink}`;
export const ARTS = DOCUMENTS.flatMap(({ id }) => [`${id}-mono`, `${id}-colour`] as const) as readonly Art[];
export const artSource = (art: Art): string => `/media/digital-xerox/${art}.webp`;

interface Machine {
  /** What lies on the glass. Every sheet of the page carries it. */
  art: Art;
  /** Sheets that the press will use: pages times copies. */
  total: number;
  pages: number;
  status: Status | null;
  /** The scene is drawing the paper of the opening, so the metal underneath may go. */
  covering: boolean;
}

const EMPTY: Machine = { art: 'record-mono', total: 12, pages: 6, status: null, covering: false };

/** What the print desk is set to. The page writes it, the scene reads it on every frame. */
export const machine: Machine = { ...EMPTY };

export function setMachine(next: Partial<Machine>): void {
  Object.assign(machine, next);
  stageLoop.poke(1200);
}
export const resetMachine = (): void => setMachine(EMPTY);

export const sheetsShown = (total: number): number => Math.max(1, Math.min(MOST_SHEETS, total));

/** Parts of the opening's scroll distance, for the page and for the scene. */
export const OPENING = { name: 'xerox-opening', scan: [0.36, 0.7] } as const;
