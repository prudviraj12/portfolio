'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { Project } from '@/content/schema';
import { smoothstep } from '@/lib/math';
import { useScrollProgress } from '@/stage/hooks';
import { StageMarker } from '@/stage/StageMarker';
import { useStage } from '@/stage/store';
import { beatPath } from './trace';
import styles from './Evaluation.module.css';

/** 85 emergencies in the evaluation. Each group has its own shape, so colour is never the only difference. */
const OUTCOMES = [
  { kind: 'rated', count: 72, label: 'rated Level 1 or 2' },
  { kind: 'review', count: 5, label: 'sent to a nurse for review' },
  { kind: 'missed', count: 8, label: 'missed' },
] as const;
type Outcome = (typeof OUTCOMES)[number]['kind'];
const BEATS = OUTCOMES.flatMap(({ kind, count }) => Array.from({ length: count }, () => kind));

/** A full beat, a small one that asks for a nurse, and a line on which nothing was noticed. */
const SHAPES: Record<Outcome, string> = {
  rated: beatPath(40),
  review: beatPath(15),
  missed: 'M0 46H100',
};

function Beat({ kind }: { kind: Outcome }) {
  return (
    <>
      <svg viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d={SHAPES[kind]} />
      </svg>
      {kind === 'rated' ? null : <i />}
    </>
  );
}

/** The whole evaluation as one recording: one beat for every emergency, written while the visitor scrolls. */
function Recording() {
  const strip = useRef<HTMLDivElement>(null);
  const calm = useStage((state) => state.motion === 'reduced');
  const written = useRef(-1);
  const write = useCallback(
    (progress: number) => {
      const node = strip.current;
      if (!node) return;
      const count = calm ? BEATS.length : Math.round(smoothstep(-0.2, 1.1, progress) * BEATS.length);
      if (count === written.current) return;
      const [from, to] =
        written.current < 0 ? [0, BEATS.length] : [count, written.current].sort((a, b) => a - b);
      for (let i = from!; i < to!; i++) node.children[i]!.toggleAttribute('data-written', i < count);
      written.current = count;
    },
    [calm],
  );
  useScrollProgress('opd-recording', strip, { start: 'top 88%', end: 'bottom 58%', onChange: write });
  useEffect(() => {
    strip.current?.setAttribute('data-writing', '');
  }, []);

  return (
    <figure className={styles.recording}>
      <div
        ref={strip}
        className={styles.strip}
        role="img"
        aria-label="85 emergencies, one mark each. 72 were rated Level 1 or 2, 5 were sent to a nurse for review and 8 were missed."
      >
        {BEATS.map((kind, i) => (
          <span key={i} data-kind={kind}>
            <Beat kind={kind} />
          </span>
        ))}
      </div>
      <figcaption>
        <ul role="list">
          {OUTCOMES.map(({ kind, count, label }) => (
            <li key={kind} data-kind={kind}>
              <span className={styles.sample} data-kind={kind} aria-hidden="true">
                <Beat kind={kind} />
              </span>
              <span>
                <strong>{count}</strong> {label}
              </span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}

export function Evaluation({ evidence }: { evidence: Project['evidence'] }) {
  const root = useRef<HTMLElement>(null);
  const [lead, ...others] = evidence.figures;
  useScrollProgress('opd-night', root, { start: 'top 90%', end: 'top 25%' });
  return (
    <section ref={root} className={styles.evidence} aria-labelledby="evidence">
      <StageMarker id="opd-seam" className={styles.edge} />
      <StageMarker id="opd-strip" className={styles.light} />
      <header>
        <h2 id="evidence">{evidence.title}</h2>
        {evidence.source ? <p className={styles.source}>{evidence.source}</p> : null}
      </header>
      {lead ? (
        <div className={styles.lead}>
          <p className={styles.number}>{lead.value}</p>
          <p className={styles.figure}>
            <strong>{lead.label}</strong>
            <span>{lead.detail}</span>
          </p>
        </div>
      ) : null}
      {/* The drawing belongs to exactly this result. If the figure is ever edited, it steps aside. */}
      {lead?.value === '90.59%' ? <Recording /> : null}
      <div className={styles.after}>
        <div className={styles.meaning}>
          {evidence.body.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
        {others.map((figure) => (
          <p key={figure.label} className={styles.figure}>
            <b>{figure.value}</b>
            <strong>{figure.label}</strong>
            <span>{figure.detail}</span>
          </p>
        ))}
      </div>
    </section>
  );
}

export function Lessons({ lessons }: { lessons: Project['lessons'] }) {
  const root = useRef<HTMLElement>(null);
  const beat = useRef<HTMLDivElement>(null);
  useScrollProgress('opd-end', root, { start: 'top 80%', end: 'bottom 60%' });
  useScrollProgress('opd-last', beat, { start: 'top 92%', end: 'bottom 40%' });
  return (
    <section ref={root} className={styles.lessons} aria-labelledby="lessons">
      <h2 id="lessons">What I took from it</h2>
      <div ref={beat} className={styles.last} data-route="last" aria-hidden="true" />
      <div className={styles.learned}>
        {lessons.map((lesson) => (
          <article key={lesson.title}>
            <h3>{lesson.title}</h3>
            <p>{lesson.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
