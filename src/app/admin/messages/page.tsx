import { desc } from 'drizzle-orm';
import { Inbox } from '@/features/admin/editor/Inbox';
import { AdminPage } from '@/features/admin/ui';
import { requireOwnerPage } from '@/server/auth';
import { getDb } from '@/server/db';
import { message } from '@/server/db/schema';
import { StorageAbsentError } from '@/server/content/errors';
export default async function MessagesPage() {
  await requireOwnerPage();
  const db = await getDb();
  if (!db) throw new StorageAbsentError();
  const { id, name, email, purpose, body, status, delivery, createdAt } = message;
  const messages = await db
    .select({ id, name, email, purpose, body, status, delivery, createdAt })
    .from(message)
    .orderBy(desc(createdAt));
  return (
    <AdminPage
      title="Inbox"
      lead="All saved messages appear here, including those without an email notification."
    >
      <Inbox initial={messages} />
    </AdminPage>
  );
}
