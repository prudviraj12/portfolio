import { stageLoop } from './loop';

/**
 * Scroll positions of named page regions, 0 to 1. The page writes them, scenes read them in their
 * frame callback. Kept outside React so that scrolling never re-renders a component.
 */
const values = new Map<string, number>();

export function setProgress(name: string, value: number): void {
  if (values.get(name) === value) return;
  values.set(name, value);
  stageLoop.poke(500);
}

export function getProgress(name: string): number {
  return values.get(name) ?? 0;
}

export function clearProgress(name: string): void {
  values.delete(name);
}
