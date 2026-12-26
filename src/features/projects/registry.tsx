import type { ComponentType } from 'react';
import type { Project } from '@/content/schema';
import { StandardProject } from './shared/StandardProject';

export interface ProjectViewProps {
  project: Project;
  author: string;
}

/**
 * Projects with their own composition, each loaded on its own. Anything the owner adds later in the
 * dashboard gets the standard layout, so a new project is complete from the first save.
 */
const VIEWS: Record<string, () => Promise<{ default: ComponentType<ProjectViewProps> }>> = {
  'opd-triage': () => import('./opd-triage/OpdTriage'),
  'gallery-organizer': () => import('./gallery-organizer/GalleryOrganizer'),
  'freelens-ai': () => import('./freelens-ai/FreelensAi'),
  ledgerly: () => import('./ledgerly/Ledgerly'),
  'coaltrack-ai': () => import('./coaltrack-ai/CoalTrackAi'),
  'digital-xerox': () => import('./digital-xerox/DigitalXerox'),
};

export async function ProjectView(props: ProjectViewProps) {
  const View = (await VIEWS[props.project.slug]?.())?.default ?? StandardProject;
  return <View {...props} />;
}
