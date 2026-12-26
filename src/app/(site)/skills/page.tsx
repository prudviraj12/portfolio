import type { Metadata } from 'next';
import { SkillsPage } from '@/features/skills/SkillsPage';
import { getContent } from '@/server/content';

export async function generateMetadata(): Promise<Metadata> {
  const { skills } = await getContent();
  return {
    title: 'Skills',
    description: `Tools Prudvi works with: ${skills.map((cluster) => cluster.name).join(', ')}. Each one shows what it is used for and which projects use it.`,
    alternates: { canonical: '/skills' },
  };
}

export default async function Skills() {
  const { skills, copy, projects } = await getContent();
  const names = Object.fromEntries(projects.map((project) => [project.slug, project.name]));
  return <SkillsPage clusters={skills} copy={copy.skills} projectNames={names} />;
}
