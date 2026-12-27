/** The keyboard on the desk: where its keys lie, and what the terminal tells it. Nothing here needs a browser. */

export interface Key {
  /** What the key types, or its name. */
  id: string;
  /** What is printed on it. */
  print: string;
  /** Middle of the key. One unit is the width of a letter key. */
  x: number;
  z: number;
  width: number;
}

const ROWS: readonly (readonly (string | readonly [id: string, width: number, print?: string])[])[] = [
  ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', ['Backspace', 2, 'back']],
  [['Tab', 1.5, 'tab'], 'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']', ['\\', 1.5]],
  [['CapsLock', 1.75, 'caps'], 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'", ['Enter', 2.25, 'run']],
  [['Shift', 2.25, 'shift'], 'z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/', ['ShiftRight', 2.75, 'shift']],
  [
    ['Control', 1.25, 'ctrl'],
    ['Meta', 1.25, ''],
    ['Alt', 1.25, 'alt'],
    [' ', 6.25, ''],
    ['AltGraph', 1.25, 'alt'],
    ['Fn', 1.25, 'fn'],
    ['ArrowUp', 1.25, 'up'],
    ['ArrowDown', 1.25, 'down'],
  ],
];
export const KEYBOARD_WIDTH = 15;
export const KEYBOARD_DEPTH = ROWS.length;

export const KEYS: readonly Key[] = ROWS.flatMap((row, line) => {
  let left = -KEYBOARD_WIDTH / 2;
  return row.map((entry) => {
    const [id, width, print = id] = typeof entry === 'string' ? [entry, 1] : entry;
    left += width;
    return { id, print, width, x: left - width / 2, z: line - (ROWS.length - 1) / 2 };
  });
});

const SHIFTED = '~!@#$%^&*()_+{}|:"<>?';
const PLAIN = "`1234567890-=[]\\;',./";

/** The key that types this character or carries this name. Null for everything that is not on the keyboard. */
export function keyFor(name: string): number | null {
  const shifted = name.length === 1 ? SHIFTED.indexOf(name) : -1;
  const id = shifted >= 0 ? PLAIN[shifted] : name.length === 1 ? name.toLowerCase() : name;
  const index = KEYS.findIndex((key) => key.id === id);
  return index < 0 ? null : index;
}

/** The key at a place on the keyboard, in units from its middle. Gaps belong to the nearest key. */
export function keyAt(x: number, z: number): number | null {
  const index = KEYS.findIndex((key) => Math.abs(key.x - x) <= key.width / 2 && Math.abs(key.z - z) <= 0.5);
  return index < 0 ? null : index;
}

/** What waits to be pressed. The scene takes from it on every frame; without a scene it simply stays empty. */
interface Stroke {
  key: number;
  /** Seconds until it is pressed. */
  wait: number;
}
export const keyboard: {
  strokes: Stroke[];
  /** Set while the keyboard is on screen. */
  live: boolean;
  /** Key under the pointer. */
  hovered: number | null;
  /** Counts the moments worth a wave of light. */
  waves: number;
  pick: ((x: number, y: number) => number | null) | null;
} = { strokes: [], live: false, hovered: null, waves: 0, pick: null };

/** Sends a ring of light through all keys. */
export function sendWave(): void {
  keyboard.waves++;
}

/** Presses the keys for a word one after the other, or a single named key at once. */
export function strike(names: string | readonly string[], pace = 0.045): void {
  if (!keyboard.live) return;
  let wait = 0;
  for (const name of names) {
    const key = keyFor(name);
    if (key === null) continue;
    keyboard.strokes.push({ key, wait });
    wait += pace;
  }
}
