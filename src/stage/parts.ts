import { smoothstep } from '@/lib/math';

/**
 * How much of the window the part of the page marked `data-part="name"` fills, 0 to 1 and eased at both ends.
 * Backdrops use it to melt from one picture into the next, at exactly the place where the text changes.
 */
export function partInView(name: string, height: number): number {
  const node = document.querySelector(`[data-part="${name}"]`);
  if (!node) return 0;
  const { top, bottom } = node.getBoundingClientRect();
  return smoothstep(0.08, 0.72, (Math.min(bottom, height) - Math.max(top, 0)) / height);
}
