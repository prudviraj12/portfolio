import { StageAnchor } from '@/stage/StageAnchor';
import { isRouteKey } from '@/stage/themes';
import type { ProjectViewProps } from '../registry';
import { ProjectLinks } from './ProjectLinks';
import styles from './StandardProject.module.css';

/** A complete, quiet layout for any project without a composition of its own. */
export function StandardProject({ project }: ProjectViewProps) {
  const { problem, build, evidence, lessons } = project;
  return (
    <>
      <header className={styles.hero}>
        <div className={styles.title}>
          <p className={styles.kicker}>{project.kicker}</p>
          <h1>{project.name}</h1>
          <p className={styles.headline}>{project.headline}</p>
          <p className={styles.role}>{project.role}</p>
          <ProjectLinks project={project} />
        </div>
        <StageAnchor
          id={`hero-${project.slug}`}
          theme={isRouteKey(project.slug) ? project.slug : 'projects'}
          className={styles.form}
        />
      </header>

      <section className={styles.section} aria-labelledby="problem">
        <h2 id="problem">{problem.title}</h2>
        <div className={styles.prose}>
          {problem.body.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="build">
        <h2 id="build">{build.title}</h2>
        <div className={styles.prose}>
          {build.body.map((text) => (
            <p key={text}>{text}</p>
          ))}
          {build.flow.length ? (
            <ol className={styles.flow}>
              {build.flow.map((step) => (
                <li key={step.name}>
                  <strong>{step.name}</strong>
                  <span>{step.detail}</span>
                </li>
              ))}
            </ol>
          ) : null}
          {build.stack.length ? (
            <dl className={styles.stack}>
              {build.stack.map((item) => (
                <div key={item.name}>
                  <dt>{item.name}</dt>
                  <dd>{item.purpose}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="evidence">
        <h2 id="evidence">{evidence.title}</h2>
        <div className={styles.prose}>
          {evidence.body.map((text) => (
            <p key={text}>{text}</p>
          ))}
          {evidence.figures.map((figure) => (
            <p key={figure.label}>
              <strong>
                {figure.value} {figure.label}.
              </strong>{' '}
              {figure.detail}
            </p>
          ))}
          {evidence.source ? <p className={styles.source}>{evidence.source}</p> : null}
          {lessons.map((lesson) => (
            <div key={lesson.title}>
              <h3>{lesson.title}</h3>
              <p>{lesson.body}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
