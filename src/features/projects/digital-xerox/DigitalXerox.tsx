import type { ProjectViewProps } from '../registry';
import { Leaflet } from './Leaflet';
import { Learned } from './Learned';
import { Opening } from './Opening';
import { PrintDesk } from './PrintDesk';
import styles from './DigitalXerox.module.css';

/**
 * The inside of a print shop. One sheet travels through all of it: past the light, over a roller, onto the glass of the
 * desk, through the press, past the counter of pages, and out as a proof.
 */
export default function DigitalXerox({ project }: ProjectViewProps) {
  return (
    <div className={styles.shop}>
      <Opening project={project} />
      <PrintDesk demo={project.demo} />
      <Leaflet build={project.build} />
      <Learned lessons={project.lessons} evidence={project.evidence} />
    </div>
  );
}
