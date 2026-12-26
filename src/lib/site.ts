/** Public address of the site. Used for canonical links, the sitemap and preview images. */
function readSiteUrl(): string {
  const raw = process.env.SITE_URL?.trim();
  if (!raw) return 'http://localhost:3000';
  try {
    return new URL(raw).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export const SITE_URL = readSiteUrl();
export const SITE_NAME = 'Prudvi';
export const absoluteUrl = (path: string): string => new URL(path, SITE_URL).toString();
