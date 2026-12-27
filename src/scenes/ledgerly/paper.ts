import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { writeWords } from '@/stage/print';

/**
 * Prints a piece of paper of the page onto a texture. Every element that is marked `data-ink` is drawn in the same
 * font at the same place, so the paper in the scene and the element in the page are the same paper.
 * Black is ink, white is paper.
 */
export function printPaper(element: HTMLElement, ratio: number): CanvasTexture {
  const frame = element.getBoundingClientRect();
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.min(2048, Math.round(frame.width * ratio)));
  canvas.height = Math.max(2, Math.min(4096, Math.round(frame.height * ratio)));
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.scale(canvas.width / frame.width, canvas.height / frame.height);
  g.fillStyle = '#000';
  for (const line of element.querySelectorAll<HTMLElement>('[data-ink]')) writeWords(g, line, frame);
  const bars = element.querySelector<SVGElement>('[data-bars]');
  if (bars) {
    const box = bars.getBoundingClientRect();
    const unit = box.width / 120;
    for (const bar of bars.querySelectorAll('rect'))
      g.fillRect(
        box.left - frame.left + Number(bar.getAttribute('x')) * unit,
        box.top - frame.top,
        Number(bar.getAttribute('width')) * unit,
        box.height,
      );
  }
  /* The print head misses a dot row now and then. */
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.fillRect(frame.width * 0.68, 0, 0.7, frame.height);
  g.fillRect(frame.width * 0.236, frame.height * 0.3, 0.6, frame.height * 0.7);
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  return texture;
}
