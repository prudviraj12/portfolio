import 'server-only';
import { createHash } from 'node:crypto';
import { and, desc, eq, gte, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { StorageAbsentError } from './content/errors';
import { getDb, schema } from './db';
import { env } from './env';
import { AppError } from './http';
/* The contact page shows these messages to visitors as they are. */
const line = (what: string) =>
  z
    .string(`Enter ${what}.`)
    .trim()
    .min(1, `Enter ${what}.`)
    .max(100, `Use at most 100 characters for ${what}.`)
    .regex(/^[^\r\n]*$/, `Write ${what} on one line.`);
export const letter = z.object({
  name: line('your name'),
  email: z.email('Enter a complete email address.').max(254, 'This email address is too long.'),
  purpose: line('the purpose'),
  body: z
    .string('Write a message.')
    .trim()
    .min(5, 'Write a message with at least 5 characters.')
    .max(4000, 'Use at most 4,000 characters for the message.'),
  website: z.literal('', 'Leave the website field empty.'),
  key: z.uuid('Reload the page, then send your message again.'),
});

/** For the inbox, newest first. The limit keeps a flooded inbox usable, and `more` says that it was reached. */
export async function listMessages(limit = 500) {
  const db = await getDb();
  if (!db) throw new StorageAbsentError();
  const { id, name, email, purpose, body, status, delivery, createdAt } = schema.message;
  const messages = await db
    .select({ id, name, email, purpose, body, status, delivery, createdAt })
    .from(schema.message)
    .orderBy(desc(createdAt))
    .limit(limit + 1);
  return { messages: messages.slice(0, limit), more: messages.length > limit };
}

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
