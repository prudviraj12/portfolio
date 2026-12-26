import { statsImport, statsRemoval } from '@/lib/stats';
import { adminRoute, json, readJson } from '@/server/http';
import { removeImport, saveStats } from '@/server/stats';

export const POST = adminRoute(async ({ request }) => {
  await saveStats(await readJson(request, statsImport));
  return json({ ok: true });
});

export const DELETE = adminRoute(async ({ request }) => {
  await removeImport(await readJson(request, statsRemoval));
  return json({ ok: true });
});
