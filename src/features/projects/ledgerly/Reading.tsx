'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project } from '@/content/schema';
import { clamp, easeInOutCubic, lerp, progressBetween, smoothstep } from '@/lib/math';
import { NARROW, useMediaQuery } from '@/lib/useMediaQuery';
import { getProgress, useScrollProgress } from '@/stage/hooks';
import { StageAnchor } from '@/stage/StageAnchor';
import { useStage } from '@/stage/store';
import { ProjectLinks } from '../shared/ProjectLinks';
import { rupees, SAMPLES } from './claims';
import { Receipt, type Field } from './Receipt';
import styles from './Reading.module.css';

const SAMPLE = SAMPLES[1]!;
const ROWS: readonly { field: Field; name: string; value: string }[] = [
  { field: 'merchant', name: 'Merchant', value: SAMPLE.merchant },
  { field: 'date', name: 'Date', value: SAMPLE.date },
  { field: 'invoice', name: 'Invoice', value: SAMPLE.invoice },
  { field: 'category', name: 'Category', value: SAMPLE.category },
  { field: 'tax', name: 'Tax', value: rupees(SAMPLE.tax) },
  { field: 'total', name: 'Amount', value: rupees(SAMPLE.total) },
];
const EVERYTHING = new Set(ROWS.map((row) => row.field));

/**
 * The coin turns on its edge, becomes the light bar of a scanner and travels down a receipt while the page is
 * scrolled. Every line it passes is copied straight across into the ledger.
 */
export function Reading({ project }: { project: Project }) {
  const root = useRef<HTMLElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const ledger = useRef<HTMLDListElement>(null);
  const metal = useRef<HTMLDivElement>(null);
  const lamp = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState(false);
  const [seen, setSeen] = useState<ReadonlySet<Field>>(new Set());
  const calm = useStage((state) => state.motion === 'reduced');
  const live = useStage((state) => state.mode === 'webgl');
  const narrow = useMediaQuery(NARROW);
  const still = calm || !live;

  const apply = useCallback(() => {
    const place = metal.current;
    const sheet = paper.current?.getBoundingClientRect();
    const frame = root.current?.getBoundingClientRect();
    if (!place || !sheet || !frame || !words.current) return;
    const { innerWidth, innerHeight } = window;
    const scrolled = still ? 0 : -frame.top;
    const progress = still ? 0 : getProgress('ledgerly-reading');

    words.current.style.opacity = String(1 - smoothstep(innerHeight * 0.3, innerHeight * 0.62, scrolled));

    const turn = easeInOutCubic(progressBetween(scrolled, innerHeight * 0.3, innerHeight * 1.05));
    const coin = narrow
      ? { x: innerWidth * 0.5, y: innerHeight * 0.31, size: Math.min(innerWidth * 0.74, innerHeight * 0.4) }
      : { x: innerWidth * 0.27, y: innerHeight * 0.47, size: Math.min(innerWidth * 0.4, innerHeight * 0.68) };
    /* The bar sinks through the window while the paper rises, so it reaches the last line in time. */
    const y = innerHeight * lerp(0.4, 0.8, smoothstep(0.45, 1, progress));
    const across = narrow ? 0 : turn;
    const size = lerp(coin.size, sheet.width * 1.07, across);
    place.style.width = `${size.toFixed(1)}px`;
    place.style.height = `${size.toFixed(1)}px`;
    place.style.left = `${(lerp(coin.x, sheet.left + sheet.width / 2, across) - size / 2).toFixed(1)}px`;
    place.style.top = `${(lerp(coin.y - (narrow ? scrolled : 0), y, across) - size / 2).toFixed(1)}px`;
    setBar(across > 0.42);
    /* On phones the coin leaves with the title, and the receipt calls the metal back as its light. */
    if (lamp.current)
      lamp.current.style.top = `${(clamp(y, sheet.top - 26, sheet.bottom + 20) - sheet.top).toFixed(1)}px`;

    if (still) return;
    const passed = new Set<Field>();
    paper.current?.querySelectorAll<HTMLElement>('[data-field]').forEach((line) => {
      const box = line.getBoundingClientRect();
      if ((narrow || turn >= 1) && box.top + box.height / 2 < y) passed.add(line.dataset.field as Field);
    });
    setSeen((before) => (before.size === passed.size ? before : passed));
  }, [still, narrow]);

  useScrollProgress('ledgerly-reading', root, { start: 'top top', end: 'bottom bottom', onChange: apply });

  /* Every ledger line stands exactly beside the line of the receipt that it was copied from. */
  useEffect(() => {
    const measure = (): void => {
      const list = ledger.current;
      const sheet = paper.current;
      if (!list || !sheet) return;
      const top = list.getBoundingClientRect().top;
      for (const row of list.children as HTMLCollectionOf<HTMLElement>) {
        const line = sheet.querySelector(`[data-field="${row.dataset.row}"]`)?.getBoundingClientRect();
        if (line) row.style.setProperty('--y', `${(line.top + line.height / 2 - top).toFixed(1)}px`);
      }
      apply();
    };
    measure();
    void document.fonts.ready.then(measure);
    const observer = new ResizeObserver(measure);
    if (paper.current) observer.observe(paper.current);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [apply]);

  const shown = still ? EVERYTHING : seen;
  return (
    <section ref={root} className={styles.reading} aria-label="Introduction">
      <div className={styles.carrier}>
        <div ref={metal} className={styles.metal}>
          <StageAnchor
            id="ledgerly-coin"
            theme="ledgerly"
            shape={bar ? 'bar' : 'coin'}
            poster="coin"
            rotation={bar ? [0.12, 0, 0] : undefined}
            steady={bar}
            ground={0}
            className={styles.fill}
          />
        </div>
      </div>

      <div ref={words} className={styles.words}>
        <h1>{project.name}</h1>
        <p className={styles.headline}>{project.headline}</p>
        <p className={styles.role}>
          {project.kicker}. <span>{project.role}</span>
        </p>
        <ProjectLinks project={project} demo />
      </div>

      <div className={styles.problem} data-place="problem">
        <h2 id="problem">{project.problem.title}</h2>
        {project.problem.body.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </div>

      <div ref={paper} className={styles.paper}>
        <Receipt sample={SAMPLE} id="reading" fields={shown} />
        {narrow && !still ? (
          <div ref={lamp} className={styles.lamp}>
            <StageAnchor
              id="ledgerly-lamp"
              theme="ledgerly"
              shape="bar"
              poster={false}
              rotation={[0.12, 0, 0]}
              steady
              ground={0}
              className={styles.fill}
            />
          </div>
        ) : null}
      </div>
      <dl ref={ledger} className={styles.ledger}>
        {ROWS.map((row) => (
          <div key={row.field} data-row={row.field} data-written={shown.has(row.field) || undefined}>
            <dt>{row.name}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
