import { StageMarker } from '@/stage/StageMarker';
import type { ProjectViewProps } from '../registry';
import { Handset } from './Handset';
import { Opening } from './Opening';
import { Sorter } from './Sorter';
import { Still } from './Still';
import styles from './GalleryOrganizer.module.css';

/**
 * The visitor goes into a phone and finds a room there. The photographs in it are drawn by the scene, in the places
 * that this layout keeps empty for them. They arrive as a loose cloud, part into notes and memories, the notes are
 * sealed in the archive, and a calm wall of memories remains.
 */
export default function GalleryOrganizer({ project }: ProjectViewProps) {
  const { problem, evidence, lessons } = project;
  return (
    <div className={styles.world}>
      <Opening project={project} />
      <div className={styles.inside}>
        <div className={styles.problem}>
          {problem.body.map((text, i) => (
            <div key={text} className={styles.said}>
              <StageMarker id={`gallery-said-${i}`} className={styles.pane} />
              <p>{text}</p>
            </div>
          ))}
          <div className={styles.notes} aria-hidden="true">
            <StageMarker id="gallery-notes" className={styles.fill} />
            <Still ids={['notes', 'whiteboard', 'textbook']} />
          </div>
          <div className={styles.memories} aria-hidden="true">
            <StageMarker id="gallery-memories" className={styles.fill} />
            <Still ids={['football', 'lake', 'kites']} />
          </div>
        </div>
        <Sorter demo={project.demo} />
        <Handset build={project.build} />
        <section className={styles.lessons} aria-labelledby="lessons">
          <div className={styles.learned}>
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
          </div>
          <div className={styles.wall} aria-hidden="true">
            <StageMarker id="gallery-wall" className={styles.fill} />
            <Still ids={['lake', 'football', 'kites', 'cake', 'rain', 'lake']} wall />
          </div>
        </section>
      </div>
    </div>
  );
}
