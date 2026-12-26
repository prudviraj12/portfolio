import type { Metadata } from 'next';
import { count, eq } from 'drizzle-orm';
import { getDb } from '@/server/db';
import { message } from '@/server/db/schema';
import type { ReactNode } from 'react';
import { AdminShell } from '@/features/admin/shell/AdminShell';
import theme from '@/features/admin/ui/theme.module.css';
import { getOwner } from '@/server/auth';
import styles from './admin.module.css';

export const metadata: Metadata = {
  title: { default: 'Dashboard', template: '%s · Dashboard' },
  description: 'Private area for the owner of this site.',
  robots: { index: false, follow: false },
};

/**
 * Colours and frame for everything under /admin. Next.js can render a page without running this again, so it
 * protects nothing: every page starts with `requireOwnerPage()`.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const owner = await getOwner();
  const db = owner ? await getDb() : null;
  const unread = await db?.select({ total: count() }).from(message).where(eq(message.status, 'unread'));
  return (
    <div className={theme.theme}>
      <noscript>
        <p className={styles.noScripts}>
          The dashboard needs JavaScript. Turn it on for this site, then reload the page.
        </p>
      </noscript>
      <AdminShell owner={owner && { email: owner.email }} unreadMessages={unread?.[0]?.total}>
        {children}
      </AdminShell>
    </div>
  );
}
