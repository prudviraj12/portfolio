import type { CSSProperties } from 'react';
import type { Project } from '@/content/schema';
import { StageMarker } from '@/stage/StageMarker';
import styles from './Entries.module.css';

/** What was learned, one step higher each time. The last entry of the account is still open. */
export function Entries({ lessons, evidence }: Pick<Project, 'lessons' | 'evidence'>) {
  const step = (i: number) => ({
    style: { '--step': i } as CSSProperties,
    pile: <StageMarker id={`ledgerly-stack-${3 + i}`} className={styles.pile} />,
  });
  const last = step(lessons.length);
  return (
    <section className={styles.entries} aria-labelledby="learned" data-place="entries">
      <h2 id="learned" data-hush>
        What I wrote down
      </h2>
      <div className={styles.steps}>
        {lessons.map((lesson, i) => (
          <article key={lesson.title} style={step(i).style}>
            <div data-hush>
              <h3>{lesson.title}</h3>
              <p>{lesson.body}</p>
            </div>
            {step(i).pile}
          </article>
        ))}
        <article className={styles.open} style={last.style}>
          <div data-hush>
            <h3>{evidence.title}</h3>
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
          {last.pile}
        </article>
      </div>
    </section>
  );
}
