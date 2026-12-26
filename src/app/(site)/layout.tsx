import { env } from '@/server/env';
import { maySeeDrafts } from '@/server/content';
import type { ReactNode } from 'react';
import { SiteShell } from '@/components/shell/SiteShell';
import { getContent } from '@/server/content';

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const { availability, contact } = await getContent();
  return (
    <SiteShell
      analytics={env.analytics}
      assistant={env.assistant.ready}
      preview={await maySeeDrafts()}
      availability={availability}
      contact={contact}
    >
      {children}
    </SiteShell>
  );
}
