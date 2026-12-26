import type { ProjectViewProps } from '../registry';
import { Descent } from './Descent';
import { DepthRule } from './DepthRule';
import { LampDesk } from './LampDesk';
import { Record } from './Record';
import { Signals } from './Signals';
import styles from './CoalTrackAi.module.css';

/** Graphite and one amber lamp. It is dark until somebody looks, and every section lies deeper than the one before. */
export default function CoalTrackAi({ project }: ProjectViewProps) {
  const { evidence, lessons } = project;
  const [empty, scale, ...others] = lessons;
  return (
    <>
      <Descent project={project} />
      <LampDesk demo={project.demo} />
      <div className={styles.deep}>
        <DepthRule />
        <Record build={project.build} />
        <section className={styles.honest} aria-labelledby="honest" data-stand="honest">
          <div data-quiet>
            <h2 id="honest">{evidence.title}</h2>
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
        <section className={styles.lessons} aria-label="What I took from it" data-stand="lessons">
          {empty ? (
            <article className={styles.empty}>
              {/* An instrument that says nothing, because it knows nothing. */}
              <div className={styles.gauge} aria-hidden="true">
                <span />
              </div>
              <div data-quiet>
                <h3>{empty.title}</h3>
                <p>{empty.body}</p>
              </div>
            </article>
          ) : null}
          {scale ? (
            <article className={styles.scale}>
              <div data-quiet>
                <h3>{scale.title}</h3>
                <p>{scale.body}</p>
              </div>
              <Signals />
            </article>
          ) : null}
          {others.map((lesson) => (
            <article key={lesson.title} data-quiet>
              <h3>{lesson.title}</h3>
              <p>{lesson.body}</p>
            </article>
          ))}
        </section>
      </div>
    </>
  );
}
