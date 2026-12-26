import type { Metadata } from 'next';
import { NotFoundPage } from '@/features/not-found/NotFoundPage';
import { getContent } from '@/server/content';

export const metadata: Metadata = { title: 'Page not found', robots: { index: false, follow: true } };

export default async function NotFound() {
  const { copy } = await getContent();
  return <NotFoundPage copy={copy.notFound} />;
}
