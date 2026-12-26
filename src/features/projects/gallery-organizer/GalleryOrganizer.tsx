import type { ProjectViewProps } from '../registry';
import { Handset } from './Handset';
import { Leaving } from './Leaving';
import { Opening } from './Opening';
import { Sorter } from './Sorter';
import styles from './GalleryOrganizer.module.css';

/** Lavender, and everything happens inside a phone. Nothing on this page leaves it until the very end. */
export default function GalleryOrganizer({ project }: ProjectViewProps) {
  const { problem, evidence, lessons } = project;
  return (
    <>
      <Opening project={project} />
      <div className={styles.inside} data-stage-cover="light">
        <div className={styles.problem}>
          {problem.body.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
        <Sorter demo={project.demo} />
        <Handset build={project.build} />
        <section className={styles.lessons} aria-labelledby="lessons">
          <h2 id="lessons">{evidence.title}</h2>
          {lessons.map((lesson) => (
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
        </section>
      </div>
      <Leaving />
    </>
  );
}
