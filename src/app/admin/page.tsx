import type { Metadata } from 'next';
import { draftMode } from 'next/headers';
import { Preview } from '@/features/admin/editor/Preview';
import { getOverview } from '@/features/admin/shell/overview';
import { OverviewFacts } from '@/features/admin/shell/OverviewFacts';
import { AdminPage } from '@/features/admin/ui';
import { requireOwnerPage } from '@/server/auth';

/* The template of a layout does not reach the page next to it. */
export const metadata: Metadata = { title: { absolute: 'Overview · Dashboard' } };

export default async function OverviewPage() {
  await requireOwnerPage();
  const facts = await getOverview();
  const open = facts.filter((fact) => fact.state !== 'good').length;
  return (
    <AdminPage
      title="Overview"
      actions={<Preview path="/" enabled={(await draftMode()).isEnabled} />}
      lead={
        open === 0
          ? 'Nothing is waiting for you.'
          : `${open === 1 ? 'One thing needs' : `${open} things need`} your attention.`
      }
    >
      <OverviewFacts facts={facts} />
    </AdminPage>
  );
}
