import type { ProjectViewProps } from '../registry';
import { StandardProject } from '../shared/StandardProject';

export default function Ledgerly(props: ProjectViewProps) {
  return <StandardProject {...props} />;
}
