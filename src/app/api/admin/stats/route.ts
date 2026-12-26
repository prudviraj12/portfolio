import { adminRoute, json, readJson } from '@/server/http';
import { saveStats } from '@/server/stats';
import { statsImport } from '@/lib/stats';
export const POST = adminRoute(async ({ request }) => {
  await saveStats(await readJson(request, statsImport));
  return json({ ok: true });
});
