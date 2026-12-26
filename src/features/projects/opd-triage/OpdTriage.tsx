import type { ProjectViewProps } from '../registry';
import { Decision } from './Decision';
import { Desk } from './Desk';
import { Evaluation, Lessons } from './Evaluation';
import { Opening } from './Opening';
import { Place } from './Place';
import styles from './OpdTriage.module.css';

/**
 * One hall, ruled like electrocardiogram paper. At night there is only a heart in it. Then the lamps come on for the
 * waiting line, the desk and the decision, and go out again for the evaluation.
 */
export default function OpdTriage({ project }: ProjectViewProps) {
  const { build, evidence, lessons } = project;
  return (
    <Place>
      <Opening project={project} />
      <div className={styles.day}>
        <Desk demo={project.demo} />
        <Decision build={build} />
        <div className={styles.ground} data-stage-cover="light" aria-hidden="true" />
      </div>
      <div className={styles.night}>
        <div className={styles.seam} data-route="seam" aria-hidden="true" />
        <Evaluation evidence={evidence} />
        {lessons.length ? <Lessons lessons={lessons} /> : null}
      </div>
    </Place>
  );
}
