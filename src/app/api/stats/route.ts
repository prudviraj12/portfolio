import { json, publicRoute } from '@/server/http';
import { readStats } from '@/server/stats';

/**
 * A network in front of the site may answer for a while without waking it, and once more while it asks again. A saved
 * copy is passed on for a moment only, so that newer numbers are not kept back.
 */
const SETTLED = 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600';
const PROVISIONAL = 'public, max-age=0, s-maxage=30, stale-while-revalidate=60';

export const GET = publicRoute(async () => {
  const stats = await readStats(true);
  const settled = stats.github !== null && !stats.github.stale;
  return json(stats, { headers: { 'Cache-Control': settled ? SETTLED : PROVISIONAL } });
});
