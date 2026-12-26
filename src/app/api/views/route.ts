import { z } from 'zod';
import { sql } from 'drizzle-orm';
import { getDb, schema } from '@/server/db';
import { env } from '@/server/env';
import { assertSameOrigin, publicRoute, readJson } from '@/server/http';
import { getPublishedContent } from '@/server/content/published';
import { paths } from '@/lib/paths';
export const POST = publicRoute(async ({ request }) => {
  assertSameOrigin(request);
  if (env.analytics && request.headers.get('dnt') !== '1' && request.headers.get('sec-gpc') !== '1') {
    const path = await readJson(request, z.string().max(100), 150);
    if (paths(await getPublishedContent()).includes(path)) {
      const t = schema.analyticsDaily;
      const db = await getDb();
      await db
        ?.insert(t)
        .values({ path, event: 'view', day: new Date().toISOString().slice(0, 10), count: 1 })
        .onConflictDoUpdate({ target: [t.day, t.event, t.path], set: { count: sql`${t.count}+1` } });
    }
  }
  return new Response(null, { status: 204 });
});
