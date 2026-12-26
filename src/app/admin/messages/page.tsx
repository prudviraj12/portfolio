import { Inbox } from '@/features/admin/editor/Inbox';
import { AdminPage, Notice } from '@/features/admin/ui';
import { requireOwnerPage } from '@/server/auth';
import { listMessages } from '@/server/contact';

export default async function MessagesPage() {
  await requireOwnerPage();
  const { messages, more } = await listMessages();
  return (
    <AdminPage
      title="Inbox"
      lead="All saved messages appear here, including those without an email notification."
    >
      {more && (
        <Notice>
          Only the newest {messages.length} messages are shown. Older ones are still saved and appear once you
          delete some of these.
        </Notice>
      )}
      <Inbox initial={messages} />
    </AdminPage>
  );
}
