'use client';

import { useRef } from 'react';
import type { Project } from '@/content/schema';
import { useScrollProgress } from '@/stage/hooks';
import { StageMarker } from '@/stage/StageMarker';
import { Overprint } from './Overprint';
import styles from './Learned.module.css';

/** What came out of the press: a proof on which two inks want the same place, and what else was learned. */
export function Learned({ lessons, evidence }: Pick<Project, 'lessons' | 'evidence'>) {
  const root = useRef<HTMLElement>(null);
  const last = useRef<HTMLDivElement>(null);
  useScrollProgress('xerox-learned', root, { start: 'top bottom', end: 'top top' });
  useScrollProgress('xerox-last', last, { start: 'top bottom', end: 'top 20%' });
  const [lead, ...others] = lessons;
  return (
    <section ref={root} className={styles.learned} aria-labelledby="learned">
      <StageMarker id="xerox-seam-proof" className={styles.seam} />
      <h2 id="learned">{evidence.title}</h2>
      {lead ? (
        <article className={styles.lead}>
          <div>
            <h3>{lead.title}</h3>
            <p>{lead.body}</p>
          </div>
          <Overprint />
        </article>
      ) : null}
      <div ref={last} className={styles.rest}>
        <StageMarker id="xerox-wheel" className={styles.wheel} />
        {others.map((lesson) => (
          <article key={lesson.title}>
            <h3>{lesson.title}</h3>
            <p>{lesson.body}</p>
          </article>
        ))}
        <div className={styles.note}>
          {evidence.body.map((text) => (
            <p key={text}>{text}</p>
          ))}
          {evidence.figures.map((figure) => (
            <p key={figure.label}>
              <strong>{figure.value}</strong> {figure.label}. {figure.detail}
            </p>
          ))}
          {evidence.source ? <p>{evidence.source}</p> : null}
        </div>
      </div>
    </section>
  );
}
