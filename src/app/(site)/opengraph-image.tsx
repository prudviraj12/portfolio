import { getPublishedContent } from '@/server/content/published';
import { linkPreview, PREVIEW_SIZE } from '@/server/preview';

export const dynamic = 'force-dynamic';
export const size = PREVIEW_SIZE;
export const contentType = 'image/png';
export const alt = 'Hi, I’m Prudvi. A sculpture of polished liquid metal.';

export default async function Image() {
  const { profile } = await getPublishedContent();
  return linkPreview({ title: profile.greeting, line: profile.roles.join(', '), theme: 'home' });
}
