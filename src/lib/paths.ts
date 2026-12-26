import type { SiteContent } from '@/content/schema';
export function paths(c: SiteContent) {
  return [
    '/',
    '/about',
    '/projects',
    '/skills',
    '/education',
    '/achievements',
    '/coding',
    '/contact',
    '/credits',
    '/privacy',
    ...c.projects.map((p) => '/projects/' + p.slug),
  ];
}
