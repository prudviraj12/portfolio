import 'server-only';
import { cache } from 'react';
import type { Project, SiteContent } from '@/content/schema';
import { seedContent } from '@/content/seed';

/**
 * Everything public pages may show. One call per request, shared by the layout, the page and metadata.
 */
export const getContent = cache(async (): Promise<SiteContent> => seedContent);

export async function getProject(slug: string): Promise<{ project: Project; index: number; projects: Project[] } | null> {
  const { projects } = await getContent();
  const index = projects.findIndex((project) => project.slug === slug);
  return index < 0 ? null : { project: projects[index]!, index, projects };
}
