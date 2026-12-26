import { stageLoop } from './loop';

/** Distance from the lower edge of the window to the middle of the dock. */
const DOCK = 54;

/**
 * Page regions marked `data-stage-cover` are opaque. When one fills the window the canvas rests.
 * Regions marked `data-stage-cover="light"` also tell the dock to darken its glass while they pass
 * behind it, so its labels stay readable on white.
 * Runs on scroll and resize; call it yourself after adding or removing the attribute.
 */
export function checkCovers(): void {
  const { innerWidth, innerHeight } = window;
  let covered = false;
  let light = false;
  for (const node of document.querySelectorAll<HTMLElement>('[data-stage-cover]')) {
    const rect = node.getBoundingClientRect();
    if (rect.left > 1 || rect.right < innerWidth - 20) continue;
    covered ||= rect.top <= 0 && rect.bottom >= innerHeight;
    light ||=
      node.dataset.stageCover === 'light' &&
      rect.top <= innerHeight - DOCK &&
      rect.bottom >= innerHeight - DOCK;
  }
  stageLoop.setCovered(covered && !document.documentElement.dataset.play);
  document.documentElement.toggleAttribute('data-over-light', light);
}

export function watchCovers(): () => void {
  window.addEventListener('scroll', checkCovers, { passive: true });
  window.addEventListener('resize', checkCovers, { passive: true });
  checkCovers();
  return () => {
    window.removeEventListener('scroll', checkCovers);
    window.removeEventListener('resize', checkCovers);
    stageLoop.setCovered(false);
    document.documentElement.removeAttribute('data-over-light');
  };
}
