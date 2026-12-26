import type { ProjectViewProps } from '../registry';
import { CrossSection } from './CrossSection';
import { Opening } from './Opening';
import { Workspace } from './Workspace';
import styles from './FreelensAi.module.css';

/** Black and electric violet. Everything on this page is arranged around one light in the middle. */
export default function FreelensAi({ project }: ProjectViewProps) {
  const { evidence, lessons } = project;
  return (
    <>
      <Opening project={project} />
      <Workspace demo={project.demo} />
      <div className={styles.solid} data-stage-cover="">
        <CrossSection build={project.build} />
        <section className={styles.standing} aria-labelledby="standing">
          <h2 id="standing">{evidence.title}</h2>
          {evidence.body.map((text) => (
            /* What works and what does not are separate sentences. They get equal weight. */
            <p key={text}>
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
        <section className={styles.lessons} aria-labelledby="lessons">
          <h2 id="lessons" className="visually-hidden">
            What I took from it
          </h2>
          {lessons.map((lesson) => (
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
