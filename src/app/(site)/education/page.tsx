import type { Metadata } from 'next';
import { EducationPage } from '@/features/education/EducationPage';
import { getContent } from '@/server/content';

export async function generateMetadata(): Promise<Metadata> {
  const { education } = await getContent();
  return {
    title: 'Education',
    description: `${education.degree} in ${education.branch} at ${education.institution}, ${education.startYear} to ${education.endYear}.`,
    alternates: { canonical: '/education' },
  };
}

export default async function Education() {
  const { education, copy, projects } = await getContent();
  const names = Object.fromEntries(projects.map((project) => [project.slug, project.name]));
  return <EducationPage education={education} copy={copy.education} projectNames={names} />;
}
