import 'server-only';
import { createHash } from 'node:crypto';
import { and, eq, gte, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from './db';
import { env } from './env';
import { AppError } from './http';
const field = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[^\r\n]+$/);
export const letter = z.object({
  name: field,
  email: z.email().max(254),
  purpose: field,
  body: z.string().trim().min(5).max(4000),
  website: z.literal(''),
  key: z.uuid(),
});
export async function submitMessage({ name, email, purpose, body, key }: z.infer<typeof letter>) {
  const db = await getDb();
  if (!db) throw new AppError(503, 'offline', 'Inbox unavailable. Please use the email link.');
  const message = schema.message;
  const contentHash = createHash('sha256')
    .update(JSON.stringify([email.toLowerCase(), name, purpose, body]))
    .digest('hex');
  const inserted = await db.transaction(async (tx) => {
    // Serialise equal messages even if a second browser has a fresh submission key.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${contentHash}))`);
    const [existing] = await tx
      .select()
      .from(message)
      .where(
        or(
          eq(message.idempotencyKey, key),
          and(eq(message.contentHash, contentHash), gte(message.createdAt, new Date(Date.now() - 600000))),
        ),
      )
      .limit(1);
    if (existing) {
      if (existing.contentHash !== contentHash)
        throw new AppError(409, 'changed', 'Please try again with a new submission.');
      return { row: existing, fresh: false };
    }
    const [row] = await tx
      .insert(message)
      .values({ name, email, purpose, body, contentHash, idempotencyKey: key })
      .returning();
    if (!row) throw new Error('Message was not stored');
    return { row, fresh: true };
  });
  if (!inserted.fresh) return { saved: true, duplicate: true, delivery: inserted.row.delivery };
  let delivery: typeof message.$inferSelect.delivery = 'not-configured';
  const settings = env.smtp;
  if (settings.ready) {
    const { host, port, login, from, notifyTo } = settings.value;
    try {
      const { createTransport } = await import('nodemailer');
      const mailer = createTransport({
        host,
        port,
        secure: port === 465,
        requireTLS: !['127.0.0.1', 'localhost', '::1'].includes(host),
        auth: login ? { user: login.user, pass: login.password } : undefined,
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 8000,
      });
      await mailer.sendMail({
        from,
        to: notifyTo,
        replyTo: email,
        subject: 'Portfolio enquiry · ' + purpose,
        text: [name, email, purpose, body].join('\n\n'),
      });
      delivery = 'delivered';
    } catch {
      delivery = 'failed';
    }
  }
  await db
    .update(message)
    .set({ delivery, deliveredAt: delivery === 'delivered' ? new Date() : null })
    .where(eq(message.id, inserted.row.id))
    .catch(() => {
      console.warn('Notification status could not be recorded');
    });
  return { saved: true, delivery };
}
