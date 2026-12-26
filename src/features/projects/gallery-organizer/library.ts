import { SAMPLE_PHOTOS, type SamplePhoto } from './photos';

/** Rules of the sorting demonstration. No React in here, so every rule can be tested on its own. */

export type Place = 'memories' | 'archive';
export type Check = 'intact' | 'damaged';

export interface Library {
  /** Where each sorted picture went, in the order of the decisions. */
  readonly decisions: readonly { readonly id: string; readonly place: Place }[];
  /** Earlier states, newest last. Undo walks back through them. */
  readonly past: readonly Library['decisions'][];
  /** Results of the last check. Any change to the archive clears them, because they no longer describe it. */
  readonly checks: Readonly<Record<string, Check>>;
  /** Copies whose content was altered on purpose, to see whether the check notices. */
  readonly damaged: readonly string[];
}

export const EMPTY: Library = { decisions: [], past: [], checks: {}, damaged: [] };

export const placeOf = (library: Library, id: string): Place | null =>
  library.decisions.find((entry) => entry.id === id)?.place ?? null;

/** Pictures still waiting, in camera roll order. The first one is the one being decided. */
export const waiting = (library: Library): SamplePhoto[] =>
  SAMPLE_PHOTOS.filter((photo) => !placeOf(library, photo.id));

export const contents = (library: Library, place: Place): SamplePhoto[] =>
  library.decisions
    .filter((entry) => entry.place === place)
    .map((entry) => SAMPLE_PHOTOS.find((photo) => photo.id === entry.id))
    .filter((photo): photo is SamplePhoto => Boolean(photo));

/** Put a picture somewhere, or move it to the other place later. Every move can be undone. */
export function send(library: Library, id: string, place: Place): Library {
  if (!SAMPLE_PHOTOS.some((photo) => photo.id === id) || placeOf(library, id) === place) return library;
  return {
    decisions: [...library.decisions.filter((entry) => entry.id !== id), { id, place }],
    past: [...library.past, library.decisions],
    checks: {},
    damaged: library.damaged.filter((entry) => entry !== id),
  };
}

export function undo(library: Library): Library {
  const decisions = library.past.at(-1);
  if (!decisions) return library;
  const archived = new Set(decisions.filter((entry) => entry.place === 'archive').map((entry) => entry.id));
  return {
    decisions,
    past: library.past.slice(0, -1),
    checks: {},
    damaged: library.damaged.filter((id) => archived.has(id)),
  };
}

/** A short fingerprint (FNV-1a, 24 bits). The same content always gives the same one. */
export function fingerprint(content: string): string {
  let hash = 0x811c9dc5;
  for (const character of content) {
    hash ^= character.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return (hash & 0xffffff).toString(16).padStart(6, '0');
}

const original = (id: string): string => `sample picture ${id}`;
export const expected = (id: string): string => fingerprint(original(id));
/** What is read back from the copy in the archive. */
export const readBack = (library: Library, id: string): string =>
  fingerprint(library.damaged.includes(id) ? `${original(id)} with one byte changed` : original(id));

/** Change one copy in the archive. Its original in the gallery is untouched. */
export function damage(library: Library, id: string): Library {
  if (placeOf(library, id) !== 'archive' || library.damaged.includes(id)) return library;
  return { ...library, damaged: [...library.damaged, id], checks: {} };
}

/** Read one copy back and compare it with the fingerprint of its original. */
export function check(library: Library, id: string): Library {
  if (placeOf(library, id) !== 'archive') return library;
  const result: Check = readBack(library, id) === expected(id) ? 'intact' : 'damaged';
  return { ...library, checks: { ...library.checks, [id]: result } };
}

/** Copy the original again. The new copy is checked straight away. */
export function copyAgain(library: Library, id: string): Library {
  return check({ ...library, damaged: library.damaged.filter((entry) => entry !== id) }, id);
}

/** Trusted only when every single file was read back and matched. */
export function verified(library: Library): boolean {
  const archive = contents(library, 'archive');
  return archive.length > 0 && archive.every((photo) => library.checks[photo.id] === 'intact');
}

/** Pictures that look as if they were in the wrong place. A suggestion, never a correction. */
export const doubts = (library: Library, place: Place): SamplePhoto[] =>
  contents(library, place).filter((photo) => (photo.kind === 'memory') !== (place === 'memories'));
