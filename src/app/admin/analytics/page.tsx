import { desc, sql } from 'drizzle-orm';
import { AdminPage, DataList, DataRow, Notice } from '@/features/admin/ui';
import { requireOwnerPage } from '@/server/auth';
import { getDb } from '@/server/db';
import { analyticsDaily } from '@/server/db/schema';
import { StorageAbsentError } from '@/server/content/errors';
import { env } from '@/server/env';
export default async function AnalyticsPage() {
  await requireOwnerPage();
  const db = await getDb();
  if (!db) throw new StorageAbsentError();
  const { path, count, event } = analyticsDaily;
  const total = sql<number>`sum(${count})`.mapWith(Number);
  const rows = await db
    .select({ path, event, total })
    .from(analyticsDaily)
    .groupBy(path, event)
    .orderBy(desc(total));
  return (
    <AdminPage
      title="Visits"
      lead="All-time counts by public page and action. Repeat visits count separately."
    >
      {!env.analytics && <Notice>Collection is off. Set ANALYTICS to on and restart to enable it.</Notice>}
      {rows.length ? (
        <DataList label="Totals">
          {rows.map((row) => (
            <DataRow
              key={row.path + row.event}
              title={row.path}
              detail={row.event}
              meta={row.total.toLocaleString('en-IN')}
            />
          ))}
        </DataList>
      ) : (
        <Notice>No visits recorded yet.</Notice>
      )}
    </AdminPage>
  );
}
