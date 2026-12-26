import { NextRequest } from 'next/server';

export const TEST_ORIGIN = 'http://localhost:3000';

interface RequestOptions {
  method?: string;
  /** Sent as JSON, unless it already is a string. */
  body?: unknown;
  /** The value of a Cookie header, as returned by the helpers in `auth.ts`. */
  cookie?: string;
  /** Set a header to null to leave it out. */
  headers?: Record<string, string | null>;
}

/** A request like the one a browser sends from a page of this site. */
export function apiRequest(path: string, options: RequestOptions = {}): NextRequest {
  const { method = 'GET', body, cookie } = options;
  const headers = new Headers({ host: new URL(TEST_ORIGIN).host, 'sec-fetch-site': 'same-origin' });
  if (method !== 'GET' && method !== 'HEAD') headers.set('origin', TEST_ORIGIN);
  if (body !== undefined) headers.set('content-type', 'application/json');
  if (cookie !== undefined) headers.set('cookie', cookie);
  for (const [name, value] of Object.entries(options.headers ?? {})) {
    if (value === null) headers.delete(name);
    else headers.set(name, value);
  }
  return new NextRequest(new URL(path, TEST_ORIGIN), {
    method,
    headers,
    body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
  });
}

/** The second argument of a route handler. */
export function routeContext<P extends object>(params: P = {} as P): { params: Promise<P> } {
  return { params: Promise.resolve(params) };
}

/** The Cookie header a browser would send after this answer. Cookies that were removed are left out. */
export function cookiesFrom(response: Response): string {
  return response.headers
    .getSetCookie()
    .filter((cookie) => !/;\s*max-age=0/i.test(cookie))
    .map((cookie) => cookie.split(';')[0] ?? '')
    .join('; ');
}
