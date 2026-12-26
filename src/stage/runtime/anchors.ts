import type { ShapeId } from '../metal/glsl/shapes';
import type { RouteKey } from '../themes';
import { stageLoop } from './loop';

export interface AnchorOptions {
  /** Take form, light and rotation from this theme. */
  theme: RouteKey;
  /** Override the form only. */
  shape?: ShapeId;
  rotation?: readonly [number, number, number];
  /** Extra scale on top of fitting the element. */
  scale?: number;
  /** Higher wins when two anchors are equally visible. */
  priority?: number;
  /** Hide the metal here because a detailed mesh has taken over. Read every frame. */
  hidden?: () => boolean;
  /** No idle motion and no lean towards the pointer, for forms that are used as a tool. */
  steady?: boolean;
  /**
   * The metal stands here as another place's form, for example the next project's. Whatever the scene of this page does
   * with the metal (dissolving it, making it beat, taking over from it) does not count here.
   */
  guest?: boolean;
  /** The visitor may take hold of the metal here and turn it. */
  grab?: boolean;
  /** Strength of the shadow and reflection on the floor, 0 to 1. Defaults to 1. */
  ground?: number;
}

export interface Anchor extends AnchorOptions {
  id: string;
  element: HTMLElement;
  order: number;
}

export interface AnchorRect {
  /** Centre and size in CSS pixels, relative to the viewport. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Anchors are ordinary elements in the page. The layout decides where they are and how big they are,
 * and the metal goes there. Responsive composition therefore stays in CSS.
 */
const anchors = new Map<string, Anchor>();
let counter = 0;
let current: string | null = null;

export function registerAnchor(id: string, element: HTMLElement, options: AnchorOptions): () => void {
  const anchor: Anchor = { ...options, id, element, order: ++counter };
  anchors.set(id, anchor);
  stageLoop.poke();
  return () => {
    if (anchors.get(id) === anchor) anchors.delete(id);
    stageLoop.poke();
  };
}

export function updateAnchor(id: string, options: AnchorOptions): void {
  const anchor = anchors.get(id);
  if (anchor) Object.assign(anchor, options);
  stageLoop.poke();
}

export function getAnchor(id: string): Anchor | undefined {
  return anchors.get(id);
}

/** Places a scene draws at without claiming the metal. */
const markers = new Map<string, HTMLElement>();

export function registerMarker(id: string, element: HTMLElement): () => void {
  markers.set(id, element);
  stageLoop.poke();
  return () => {
    if (markers.get(id) === element) markers.delete(id);
    stageLoop.poke();
  };
}

/** The element behind a marker or an anchor. */
export function placeOf(id: string): HTMLElement | undefined {
  return markers.get(id) ?? anchors.get(id)?.element;
}

export function readRect(element: HTMLElement): AnchorRect {
  const rect = element.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    width: rect.width,
    height: rect.height,
  };
}

function presence(rect: AnchorRect, width: number, height: number): number {
  const visibleX = Math.min(rect.x + rect.width / 2, width) - Math.max(rect.x - rect.width / 2, 0);
  const visibleY = Math.min(rect.y + rect.height / 2, height) - Math.max(rect.y - rect.height / 2, 0);
  if (visibleX <= 0 || visibleY <= 0) return 0;
  return (visibleX * visibleY) / Math.max(rect.width * rect.height, 1);
}

export interface ActiveAnchor {
  anchor: Anchor;
  rect: AnchorRect;
  presence: number;
}

/**
 * The anchor that currently owns the metal. Slight preference for the present owner avoids flicker.
 * When every anchor has been scrolled away the nearest one keeps it, so the metal leaves with its place
 * in the page and never hangs over the text.
 */
export function activeAnchor(width: number, height: number): ActiveAnchor | null {
  let best: ActiveAnchor | null = null;
  let bestScore = 0;
  let nearest: ActiveAnchor | null = null;
  let nearestGap = Infinity;
  for (const anchor of anchors.values()) {
    if (!anchor.element.isConnected) continue;
    const rect = readRect(anchor.element);
    if (rect.width === 0 || rect.height === 0) continue;
    const seen = presence(rect, width, height);
    if (seen === 0) {
      const gap =
        Math.max(-(rect.y + rect.height / 2), rect.y - rect.height / 2 - height, 0) -
        (anchor.id === current ? 40 : 0);
      if (gap < nearestGap) {
        nearest = { anchor, rect, presence: 0 };
        nearestGap = gap;
      }
      continue;
    }
    const score = seen + (anchor.priority ?? 0) + (anchor.id === current ? 0.12 : 0);
    if (score > bestScore) {
      best = { anchor, rect, presence: seen };
      bestScore = score;
    }
  }
  const owner = best ?? nearest;
  current = owner?.anchor.id ?? null;
  return owner;
}
