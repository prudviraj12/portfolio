import { Structured } from '@/components/Structured';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProjectFrame } from '@/features/projects/shared/ProjectFrame';
import { ProjectView } from '@/features/projects/registry';
import { getContent, getProject } from '@/server/content';

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await getProject((await params).slug);
  if (!found) return { title: 'Project not found', robots: { index: false } };
  const { project } = found;
  return {
    title: project.seo.title,
    description: project.seo.description,
    alternates: { canonical: `/projects/${project.slug}` },
    openGraph: {
      type: 'article',
      title: project.seo.title,
      description: project.seo.description,
      url: `/projects/${project.slug}`,
    },
  };
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const [found, { profile }] = await Promise.all([getProject(slug), getContent()]);
  if (!found) notFound();
  const { project, index, projects } = found;
  const neighbour = (step: number) => {
    const other = projects[(index + step + projects.length) % projects.length]!;
    return { slug: other.slug, name: other.name, headline: other.headline };
  };
  return (
    <ProjectFrame
      slug={project.slug}
      index={index}
      total={projects.length}
      previous={neighbour(-1)}
      next={neighbour(1)}
    >
      <Structured profile={profile} project={project} />
      <ProjectView project={project} author={profile.displayName} />
    </ProjectFrame>
  );
}
