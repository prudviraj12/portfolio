import { draftMode } from 'next/headers';
import { z } from 'zod';
import { adminRoute, json, readJson } from '@/server/http';
export const POST = adminRoute(async ({ request }) => {
  const { enabled } = await readJson(request, z.object({ enabled: z.boolean() }));
  const mode = await draftMode();
  if (enabled) mode.enable();
  else mode.disable();
  return json({ enabled });
});
