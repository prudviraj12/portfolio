import { stageLoop } from './loop';

/**
 * Page regions marked `data-stage-cover` are opaque. When one fills the window the canvas rests.
 * Runs on scroll and resize; call it yourself after adding or removing the attribute.
 */
export function checkCovers(): void {
  let covered = false;
  for (const node of document.querySelectorAll<HTMLElement>('[data-stage-cover]')) {
    const rect = node.getBoundingClientRect();
    if (rect.top <= 0 && rect.bottom >= window.innerHeight && rect.left <= 1 && rect.right >= window.innerWidth - 20) {
      covered = true;
      break;
    }
  }
  stageLoop.setCovered(covered);
}

export function watchCovers(): () => void {
  window.addEventListener('scroll', checkCovers, { passive: true });
  window.addEventListener('resize', checkCovers, { passive: true });
  checkCovers();
  return () => {
    window.removeEventListener('scroll', checkCovers);
    window.removeEventListener('resize', checkCovers);
    stageLoop.setCovered(false);
  };
}
