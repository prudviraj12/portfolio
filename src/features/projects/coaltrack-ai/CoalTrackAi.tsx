import type { ProjectViewProps } from '../registry';
import { Descent } from './Descent';
import { LampDesk } from './LampDesk';
import { Record } from './Record';
import { SEVERITIES } from './risk';
import { Severity } from './Severity';
import styles from './CoalTrackAi.module.css';

/** Graphite and one amber lamp. It is dark until somebody looks. */
export default function CoalTrackAi({ project }: ProjectViewProps) {
  const { evidence, lessons } = project;
  const [empty, scale, ...others] = lessons;
  return (
    <>
      <Descent project={project} />
      <LampDesk demo={project.demo} />
      <div className={styles.solid} data-stage-cover="">
        <Record build={project.build} />
        <section className={styles.honest} aria-labelledby="honest">
          <h2 id="honest">{evidence.title}</h2>
          <div>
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
        </section>
        <section className={styles.lessons} aria-label="What I took from it">
          {empty ? (
            <article className={styles.empty}>
              <h3>{empty.title}</h3>
              <p>{empty.body}</p>
            </article>
          ) : null}
          {scale ? (
            <article className={styles.scale}>
              <div>
                <h3>{scale.title}</h3>
                <p>{scale.body}</p>
              </div>
              <ul role="list" aria-label="The scale used on this page">
                {SEVERITIES.map((level) => (
                  <li key={level}>
                    <Severity level={level} />
                  </li>
                ))}
              </ul>
            </article>
          ) : null}
          {others.map((lesson) => (
            <article key={lesson.title}>
              <h3>{lesson.title}</h3>
              <p>{lesson.body}</p>
            </article>
          ))}
        </section>
      </div>
    </>
  );
}
