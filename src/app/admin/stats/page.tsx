import { StatsImport } from '@/features/admin/editor/StatsImport';
import { AdminPage, DataList, DataRow, DateTime, Notice } from '@/features/admin/ui';
import { requireOwnerPage } from '@/server/auth';
import { getDb } from '@/server/db';
import { externalStat } from '@/server/db/schema';
import { StorageAbsentError } from '@/server/content/errors';
export default async function StatsPage() {
  await requireOwnerPage();
  const db = await getDb();
  if (!db) throw new StorageAbsentError();
  const { source, origin, fetchedAt, status } = externalStat;
  const rows = await db.select({ source, origin, fetchedAt, status }).from(externalStat);
  return (
    <AdminPage
      title="Statistics"
      lead="Sources used on the Coding page. Dates indicate the last successful update."
    >
      {rows.length ? (
        <DataList label="Sources">
          {rows.map((row) => (
            <DataRow
              key={row.source}
              title={row.source}
              detail={row.origin}
              status={row.status}
              meta={row.fetchedAt ? <DateTime value={row.fetchedAt} /> : 'No data yet'}
            />
          ))}
        </DataList>
      ) : (
        <Notice>No sources have been cached yet.</Notice>
      )}
      <StatsImport />
    </AdminPage>
  );
}
