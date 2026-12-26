import type { Metadata } from 'next';
import { ProjectsPage, type OverviewProject } from '@/features/projects/overview/ProjectsPage';
import { getContent } from '@/server/content';

export async function generateMetadata(): Promise<Metadata> {
  const { copy, projects } = await getContent();
  return {
    title: 'Projects',
    description: `${copy.projects.title} by Prudvi: ${projects.map((project) => project.name).join(', ')}. Each with an interactive demonstration.`,
    alternates: { canonical: '/projects' },
  };
}

export default async function Projects() {
  const { copy, projects } = await getContent();
  const list: OverviewProject[] = projects.map((project) => ({
    slug: project.slug,
    name: project.name,
    alias: project.alias,
    kicker: project.kicker,
    headline: project.headline,
    summary: project.summary,
    role: project.role,
    stack: project.build.stack.map((item) => item.name),
    repository: project.repository.url,
  }));
  return <ProjectsPage copy={copy.projects} projects={list} />;
}
