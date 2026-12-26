/**
 * How far a region of the page has been scrolled, 0 to 1.
 *
 * Measured from the live position at every scroll event, so nothing has to be refreshed when the layout changes, and
 * nothing runs while the page stands still. Positions read like in ScrollTrigger: `top bottom` is the moment when the
 * top of the region meets the bottom of the window, `bottom 62%` when its bottom is 62% down the window.
 */
interface Edge {
  /** Place on the region, 0 at its top and 1 at its bottom. */
  region: number;
  /** Place in the window, 0 at its top and 1 at its bottom. */
  view: number;
}

interface Region {
  node: HTMLElement;
  start: Edge;
  end: Edge;
  report: (progress: number) => void;
  last: number;
}

const WORDS: Record<string, number> = { top: 0, center: 0.5, bottom: 1 };

function share(word: string): number {
  const known = WORDS[word];
  if (known !== undefined) return known;
  const value = Number.parseFloat(word);
  if (!word.endsWith('%') || !Number.isFinite(value)) throw new Error(`Unknown scroll position "${word}"`);
  return value / 100;
}

export function parseEdge(text: string): Edge {
  const [region = 'top', view = 'top'] = text.trim().split(/\s+/);
  return { region: share(region), view: share(view) };
}

/** Progress of a region whose top is `top` pixels below the upper edge of a window that is `window` pixels high. */
export function progressOf(top: number, height: number, window: number, start: Edge, end: Edge): number {
  const past = (edge: Edge): number => edge.view * window - (top + edge.region * height);
  const distance = past(start) - past(end);
  if (distance <= 0) return past(start) >= 0 ? 1 : 0;
  return Math.min(1, Math.max(0, past(start) / distance));
}

const regions = new Set<Region>();
let resizes: ResizeObserver | null = null;

function measure(region: Region): void {
  const rect = region.node.getBoundingClientRect();
  /* Out of the document or not laid out: keep the last known value. */
  if (rect.width === 0 && rect.height === 0) return;
  const progress = progressOf(rect.top, rect.height, window.innerHeight, region.start, region.end);
  if (progress === region.last) return;
  region.last = progress;
  region.report(progress);
}

const measureAll = (): void => {
  for (const region of regions) measure(region);
};

/** Scroll events arrive once per frame, before animation frames, so scenes always read the present position. */
export function watchRegion(
  node: HTMLElement,
  start: string,
  end: string,
  report: (progress: number) => void,
): () => void {
  const region: Region = { node, start: parseEdge(start), end: parseEdge(end), report, last: Number.NaN };
  if (regions.size === 0) {
    window.addEventListener('scroll', measureAll, { passive: true });
    window.addEventListener('resize', measureAll, { passive: true });
    resizes = new ResizeObserver(measureAll);
    resizes.observe(document.body);
  }
  regions.add(region);
  measure(region);
  return () => {
    regions.delete(region);
    if (regions.size > 0) return;
    window.removeEventListener('scroll', measureAll);
    window.removeEventListener('resize', measureAll);
    resizes?.disconnect();
    resizes = null;
  };
}
