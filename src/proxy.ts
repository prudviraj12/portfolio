import { NextResponse, type NextRequest } from 'next/server';

const isDevelopment = process.env.NODE_ENV === 'development';
const isHttps = process.env.SITE_URL?.startsWith('https://') ?? false;

function contentSecurityPolicy(nonce: string): string {
  const directives: Record<string, string> = {
    'default-src': "'self'",
    'script-src': `'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment ? " 'unsafe-eval'" : ''}`,
    /* Stylesheets need the nonce. Style attributes carry only numbers and theme colours written by React. */
    'style-src': `'self' ${isDevelopment ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    'style-src-attr': "'unsafe-inline'",
    'img-src': "'self' data: blob:",
    'font-src': "'self'",
    'connect-src': isDevelopment ? "'self' ws: wss:" : "'self'",
    'media-src': "'self'",
    'worker-src': "'self'",
    'manifest-src': "'self'",
    'object-src': "'none'",
    'frame-src': "'self'",
    'base-uri': "'self'",
    'form-action': "'self'",
    'frame-ancestors': "'none'",
  };
  const policy = Object.entries(directives).map(([name, value]) => `${name} ${value}`);
  if (isHttps) policy.push('upgrade-insecure-requests');
  return policy.join('; ');
}

/** Gives every document its own nonce, and keeps private areas out of indexes and shared caches. */
export function proxy(request: NextRequest): NextResponse {
  const nonce = btoa(crypto.randomUUID());
  const policy = contentSecurityPolicy(nonce);
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', policy);

  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  if (isHttps) response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');

  const { pathname } = request.nextUrl;
  if (pathname.startsWith('/admin')) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    response.headers.set('Cache-Control', 'private, no-store');
  }
  return response;
}

/* offline.html has no scripts, and its inline style would be blocked: the stored copy cannot get a new nonce. */
export const config = {
  matcher: [
    {
      source:
        '/((?!api/|_next/static|_next/image|media/|icons/|favicon.ico|sw.js|offline.html|robots.txt|sitemap.xml|manifest.webmanifest).*)',
      /* Only the router's own data requests. A document that a browser loads ahead of time needs its policy too. */
      missing: [{ type: 'header', key: 'next-router-prefetch' }],
    },
  ],
};
