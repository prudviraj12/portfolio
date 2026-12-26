import type { ProjectViewProps } from '../registry';
import { Claim } from './Claim';
import { Reading } from './Reading';
import { Sequence } from './Sequence';
import styles from './Ledgerly.module.css';

/** A charcoal desk, ivory paper and emerald ink. Paper on the left, the book on the right, all the way down. */
export default function Ledgerly({ project }: ProjectViewProps) {
  const { evidence, lessons } = project;
  return (
    <>
      <Reading project={project} />
      <Claim demo={project.demo} />
      <div className={styles.book} data-stage-cover="light">
        <Sequence build={project.build} />
        <section className={styles.entries} aria-labelledby="learned">
          <h2 id="learned">What I wrote down</h2>
          {lessons.map((lesson) => (
            <article key={lesson.title}>
              <h3>{lesson.title}</h3>
              <p>{lesson.body}</p>
            </article>
          ))}
          <article className={styles.open}>
            <h3>{evidence.title}</h3>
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
          </article>
        </section>
      </div>
    </>
  );
}
