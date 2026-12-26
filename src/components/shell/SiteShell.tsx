'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { watchSound } from '@/audio/player';
import type { Availability, Contact } from '@/content/schema';
import { StageNavigationProvider } from '@/stage/navigation';
import { StageHost } from '@/stage/StageHost';
import { useStage } from '@/stage/store';
import { routeKeyFromPath, STAGE_THEMES } from '@/stage/themes';
import { Extras } from './Extras';
import { Cursor } from './Cursor';
import { Dock } from './Dock';
import { Header } from './Header';
import { Menu } from './Menu';

/** Persistent frame around every public page: stage, header, dock, menu. */
export function SiteShell({
  children,
  availability,
  contact,
  analytics,
  assistant,
  preview,
}: {
  analytics: boolean;
  assistant: boolean;
  preview: boolean;
  children: ReactNode;
  availability: Availability;
  contact: Contact;
}) {
  const pathname = usePathname();
  const key = routeKeyFromPath(pathname);
  const theme = STAGE_THEMES[key];
  const [menuOpen, setMenuOpen] = useState(false);
  const destination = useStage((state) => state.destination);
  const background = STAGE_THEMES[destination ?? key].background;

  useEffect(() => {
    document.documentElement.style.setProperty('--page-background', background);
  }, [background]);

  useEffect(watchSound, []);

  return (
    <StageNavigationProvider>
      <div
        id="site"
        data-route={key}
        style={
          {
            '--accent': theme.accent,
            '--accent-soft': theme.accentSoft,
            ...(theme.quiet ? { '--quiet': theme.quiet } : null),
          } as React.CSSProperties
        }
      >
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <StageHost />
        <Header availability={availability} />
        <main id="main" tabIndex={-1}>
          <div id="page">{children}</div>
        </main>
        <Dock onOpenMenu={() => setMenuOpen(true)} menuOpen={menuOpen} />
        <Menu open={menuOpen} onClose={() => setMenuOpen(false)} contact={contact} />
        <Extras analytics={analytics} hosted={assistant} preview={preview} />
        <Cursor />
      </div>
    </StageNavigationProvider>
  );
}
