import { z } from 'zod';
import { adminRoute, json, readJson } from '@/server/http';
import { deleteFile, listFiles, upload } from '@/server/assets';
export const GET = adminRoute(async () => json(await listFiles()));
export const POST = adminRoute(async ({ request }) => json(await upload(request)));
export const DELETE = adminRoute(async ({ request }) => {
  const { id } = await readJson(request, z.object({ id: z.uuid() }));
  await deleteFile(id);
  return json({ id });
});
