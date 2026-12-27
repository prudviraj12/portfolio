'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { lerp } from '@/lib/math';
import { stageLoop } from '@/stage/hooks';
import { lengths, toPath, wayThrough, writtenAt } from './route';
import { signals } from './signals';
import { lastBeat } from './trace';
import styles from './OpdTriage.module.css';

/** Place of an element inside another one, without the transforms it may have at the moment. */
function placeIn(
  root: HTMLElement,
  element: HTMLElement,
): { x: number; y: number; width: number; height: number } {
  let [x, y] = [0, 0];
  for (
    let node: HTMLElement | null = element;
    node && node !== root;
    node = node.offsetParent as HTMLElement | null
  ) {
    x += node.offsetLeft;
    y += node.offsetTop;
  }
  return { x, y, width: element.offsetWidth, height: element.offsetHeight };
}

/** Finds the way of the line from the front of the waiting line, past the desk and the decision, into the night. */
function survey(root: HTMLElement): void {
  /* The last call can come when the page is already being replaced. */
  if (!root.isConnected || root.clientWidth === 0) return;
  const find = (name: string): HTMLElement | null => root.querySelector(`[data-route="${name}"]`);
  const [line, desk, strip, sheet, rail, seam, last] = [
    'line',
    'desk',
    'strip',
    'sheet',
    'rail',
    'seam',
    'last',
  ].map(find);
  const width = root.clientWidth;
  if (line && desk && strip && sheet && rail && seam) {
    /* The waiting line is pinned while it is on its way. What counts is where it ends up. */
    const pin = line.closest<HTMLElement>('[data-pin]')!;
    const opening = pin.parentElement!;
    const release = opening.offsetTop + opening.offsetHeight - pin.offsetHeight;
    const start = release + placeIn(pin, line).y;
    signals.release = release;

    const margin = Math.max(9, (parseFloat(getComputedStyle(desk).paddingLeft) || 0) * 0.42);
    const paper = placeIn(root, strip);
    const table = placeIn(root, sheet);
    const area = placeIn(root, desk);
    const stops = placeIn(root, rail);
    const down = stops.x + signals.rail.x;
    const end = placeIn(root, seam).y;
    const turn = area.y + area.height;
    const swing = Math.min(margin * 0.55, 18);
    const reading = paper.y + paper.height * 0.65;
    const wide = width >= 1120;
    const corners = [
      { x: margin + 60, y: start },
      {
        x: margin,
        y: start,
        beat: { at: Math.min(280, (reading - start) * 0.5), length: 190, height: swing },
      },
      ...(wide
        ? [
            { x: margin, y: reading },
            {
              x: width - margin,
              y: reading,
              beat: { at: (table.height - paper.height) * 0.55, length: 190, height: swing },
            },
            { x: width - margin, y: turn },
          ]
        : width >= 1024
          ? [{ x: margin, y: turn }]
          : []),
      /* In one column the line stays beside the text and only visits its own stops. */
      ...(width >= 1024
        ? [
            { x: down, y: turn },
            { x: down, y: end },
          ]
        : [
            { x: margin, y: stops.y - 30 },
            { x: down, y: stops.y - 30 },
            { x: down, y: stops.y + stops.height + 8 },
            { x: margin, y: stops.y + stops.height + 8 },
            { x: margin, y: end },
          ]),
    ];
    const points = wayThrough(corners);
    signals.route = { from: root, points, when: writtenAt(points) };
  }
  if (last) {
    const box = placeIn(root, last);
    const base = box.y + box.height * 0.78;
    const [from, to] = [box.x, box.x + box.width];
    const points: number[] = [-20, base];
    const count = 700;
    for (let i = 0; i <= count; i++)
      points.push(lerp(from, to, i / count), base - lastBeat(i / count) * box.height * 0.72);
    points.push(width + 20, base);
    signals.last = { from: root, points, when: lengths(points) };
  }
  const drawing = root.querySelector<SVGSVGElement>('[data-drawing]');
  if (drawing && document.documentElement.dataset.stage !== 'webgl') {
    drawing.children[0]!.setAttribute('d', signals.route ? toPath(signals.route.points) : '');
    drawing.children[1]!.setAttribute('d', signals.last ? toPath(signals.last.points) : '');
  }
  stageLoop.poke();
}

/** The hall as the page knows it: it holds the content, finds the way of the line, and draws both without live 3D. */
export function Place({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    signals.root = node;
    for (const block of node.querySelectorAll<HTMLElement>('[data-copy]')) signals.copy.add(block);
    const observer = new ResizeObserver(() => survey(node));
    observer.observe(node);
    return () => {
      observer.disconnect();
      signals.root = signals.route = signals.last = null;
      signals.copy.clear();
    };
  }, []);
  return (
    <div ref={root} className={styles.place} data-opd>
      {children}
      <svg className={styles.drawing} data-drawing aria-hidden="true" focusable="false">
        <path />
        <path />
      </svg>
    </div>
  );
}
