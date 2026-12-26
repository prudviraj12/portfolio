import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/server/db';
import { message } from '@/server/db/schema';
import { StorageAbsentError } from '@/server/content/errors';
import { adminRoute, AppError, json, readJson } from '@/server/http';

export const POST = adminRoute(async ({ request }) => {
  const { action, id } = await readJson(
    request,
    z.object({ action: z.enum(['read', 'unread', 'archived', 'delete']), id: z.uuid() }),
  );
  const db = await getDb();
  if (!db) throw new StorageAbsentError();
  const filter = eq(message.id, id);
  const result =
    action === 'delete'
      ? await db.delete(message).where(filter).returning({ id: message.id })
      : await db
          .update(message)
          .set({
            status: action,
            readAt: action === 'unread' ? null : action === 'read' ? new Date() : undefined,
            archivedAt: action === 'archived' ? new Date() : null,
          })
          .where(filter)
          .returning({ id: message.id });
  if (!result.length) throw new AppError(404, 'not-found', 'Message no longer available.');
  return json({ id });
});
