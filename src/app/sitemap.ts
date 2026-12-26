import { getPublishedContent } from '@/server/content/published';
import { paths } from '@/lib/paths';
import { absoluteUrl } from '@/lib/site';
export const dynamic = 'force-dynamic';
export default async function sitemap() {
  return paths(await getPublishedContent()).map((path) => ({ url: absoluteUrl(path) }));
}
