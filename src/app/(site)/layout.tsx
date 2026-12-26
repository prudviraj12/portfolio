import type { ReactNode } from 'react';
import { SiteShell } from '@/components/shell/SiteShell';
import { getContent } from '@/server/content';

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const { availability, contact } = await getContent();
  return (
    <SiteShell availability={availability} contact={contact}>
      {children}
    </SiteShell>
  );
}
