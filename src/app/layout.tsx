import { Analytics } from '@vercel/analytics/next';
import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { getContent } from '@/server/content';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import { fontVariables } from './fonts';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const { profile } = await getContent();
  const description = `${profile.displayName} (${profile.fullName}) is a ${profile.roles.join(', ').toLowerCase()} in ${profile.city}, ${profile.country}. Explore interactive project demonstrations.`;
  return {
    metadataBase: new URL(SITE_URL),
    applicationName: SITE_NAME,
    icons: { apple: '/icons/apple-touch-icon.png' },
    title: {
      default: `${profile.displayName} · ${profile.roles.slice(0, 2).join(' and ')}`,
      template: `%s · ${profile.displayName}`,
    },
    description,
    authors: [{ name: profile.fullName }],
    creator: profile.fullName,
    formatDetection: { telephone: false, address: false, email: false },
    openGraph: { type: 'website', siteName: SITE_NAME, locale: 'en_IN' },
    twitter: { card: 'summary_large_image' },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'dark',
  themeColor: '#080808',
};

/**
 * Runs before the first paint. Decides between live 3D and still images, and applies the motion setting,
 * so that nothing flashes when React takes over.
 */
const BOOT = `(function(){var d=document.documentElement,g=function(k){try{return localStorage.getItem(k)}catch(e){return null}},c=navigator.connection;
var still=/[?&]stage=static(&|$)/.test(location.search)||g('pr:scenes')==='off'||(c&&c.saveData)||!window.WebGL2RenderingContext;
d.dataset.stage=still?'static':'pending';
var m=g('pr:motion');

d.dataset.motion=m==='reduced'||(m!=='full'&&matchMedia('(prefers-reduced-motion: reduce)').matches)?'reduced':'full'})()`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <head>
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: BOOT }} />
      </head>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
