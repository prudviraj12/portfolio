import type { ComponentType } from 'react';
import type { Project } from '@/content/schema';
import { StandardProject } from './shared/StandardProject';

export interface ProjectViewProps {
  project: Project;
  author: string;
}

/**
 * Projects with their own composition. Anything the owner adds later in the dashboard gets the
 * standard layout, so a new project is complete from the first save.
 */
const VIEWS: Record<string, ComponentType<ProjectViewProps>> = {};

export function ProjectView(props: ProjectViewProps) {
  const View = VIEWS[props.project.slug] ?? StandardProject;
  return <View {...props} />;
}
