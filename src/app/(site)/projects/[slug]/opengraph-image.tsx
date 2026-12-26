import { notFound } from 'next/navigation';
import { getPublishedContent } from '@/server/content/published';
import { linkPreview, PREVIEW_SIZE } from '@/server/preview';
import { routeKeyFromPath } from '@/stage/themes';

export const dynamic = 'force-dynamic';
export const size = PREVIEW_SIZE;
export const contentType = 'image/png';
export const alt = 'The name of the project beside its form in liquid metal.';

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { projects } = await getPublishedContent();
  const project = projects.find((entry) => entry.slug === slug);
  if (!project) notFound();
  return linkPreview({
    title: project.name,
    line: project.headline,
    theme: routeKeyFromPath(`/projects/${slug}`),
  });
}
