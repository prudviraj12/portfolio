import { Files } from '@/features/admin/editor/Files';
import { AdminPage } from '@/features/admin/ui';
import { listFiles } from '@/server/assets';
import { requireOwnerPage } from '@/server/auth';

export default async function AssetsPage() {
  await requireOwnerPage();
  return (
    <AdminPage
      title="Files"
      width="wide"
      lead="Files stay private until you attach them to a published event. Check for sensitive details before publishing."
    >
      <Files initial={await listFiles()} />
    </AdminPage>
  );
}
