import 'server-only';
import { env } from '../env';
import { AppError } from './errors';

function hostOf(origin: string): string | null {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

/**
 * Whether a browser sent this request from a page of this site. Browsers set both headers themselves and a page
 * cannot change them. The host alone is compared for the request's own address, because behind a proxy that ends
 * TLS the site sees http while the page is https.
 */
function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');
  if (origin === null && fetchSite === null) return false;
  if (fetchSite !== null && fetchSite !== 'same-origin') return false;
  if (origin === null) return true;
  if (origin === env.siteUrl) return true;
  const ownHost = request.headers.get('host') ?? hostOf(request.url);
  return ownHost !== null && hostOf(origin) === ownHost;
}

/** Throws a 403 unless the request comes from this site. Use it for everything that changes something. */
export function assertSameOrigin(request: Request): void {
  if (!isSameOrigin(request)) {
    throw new AppError(403, 'cross-site', 'This request did not come from this site, so it was refused.');
  }
}
