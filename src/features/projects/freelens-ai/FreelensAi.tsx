import type { ProjectViewProps } from '../registry';
import { CrossSection } from './CrossSection';
import { Opening } from './Opening';
import { StillNetwork } from './StillNetwork';
import { Workspace } from './Workspace';
import styles from './FreelensAi.module.css';

/** Black and electric violet. Everything on this page is arranged around one light that travels down it. */
export default function FreelensAi({ project }: ProjectViewProps) {
  const { evidence, lessons } = project;
  return (
    <div className={styles.mind}>
      <StillNetwork />
      <Opening project={project} />
      <Workspace demo={project.demo} />
      <CrossSection build={project.build} />
      <section className={styles.standing} aria-labelledby="standing">
        <h2 id="standing">{evidence.title}</h2>
        {evidence.body.map((text) => (
          /* What works and what does not are separate sentences. They get equal weight. */
          <p key={text} data-quiet>
            {text.split(/(?<=\.)\s+/).map((sentence) => (
              <span key={sentence}>{sentence} </span>
            ))}
          </p>
        ))}
        {evidence.figures.map((figure) => (
          <p key={figure.label}>
            <strong>{figure.value}</strong> {figure.label}. {figure.detail}
          </p>
        ))}
        {evidence.source ? <p>{evidence.source}</p> : null}
      </section>
      <section
        className={styles.lessons}
        aria-labelledby="lessons"
        data-threads="lessons"
        data-zone="lessons"
      >
        <h2 id="lessons" className="visually-hidden">
          What I took from it
        </h2>
        {lessons.map((lesson, i) => (
          <article key={lesson.title}>
            <div data-quiet>
              <h3>{lesson.title}</h3>
              <p>{lesson.body}</p>
            </div>
            {/* The first two have a picture of their own: an answer with its sources, and a gate that keeps some. */}
            {i === 0 ? (
              <div className={styles.grounded} aria-hidden="true">
                <i data-nucleus />
                {Array.from({ length: 5 }, (_, k) => (
                  <b key={k} data-thread data-lit="" data-source="" />
                ))}
              </div>
            ) : i === 1 ? (
              <div className={styles.sieve} aria-hidden="true">
                <i data-gate="" />
              </div>
            ) : null}
          </article>
        ))}
      </section>
    </div>
  );
}
