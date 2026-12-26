import { absoluteUrl } from '@/lib/site';

/* The address of the site is known when it runs, not when it is built. */
export const dynamic = 'force-dynamic';

export default function robots() {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/'] },
    sitemap: absoluteUrl('/sitemap.xml'),
  };
}
