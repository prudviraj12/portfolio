import type { ProjectViewProps } from '../registry';
import { StandardProject } from '../shared/StandardProject';

export default function GalleryOrganizer(props: ProjectViewProps) {
  return <StandardProject {...props} />;
}
