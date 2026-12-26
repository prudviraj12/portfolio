import type { ProjectViewProps } from '../registry';
import { Leaflet } from './Leaflet';
import { Opening } from './Opening';
import { Overprint } from './Overprint';
import { PrintDesk } from './PrintDesk';
import styles from './DigitalXerox.module.css';

/** Cobalt, warm paper and black. Everything on this page has been through a printer. */
export default function DigitalXerox({ project }: ProjectViewProps) {
  const { evidence, lessons } = project;
  const [lead, ...others] = lessons;
  return (
    <>
      <Opening project={project} />
      <div className={styles.paper} data-stage-cover="light">
        <PrintDesk demo={project.demo} />
        <Leaflet build={project.build} />
        <section className={styles.learned} aria-labelledby="learned">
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
          <div className={styles.rest}>
            {others.map((lesson) => (
              <article key={lesson.title}>
                <h3>{lesson.title}</h3>
                <p>{lesson.body}</p>
              </article>
            ))}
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
          </div>
        </section>
      </div>
    </>
  );
}
