import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { getPublishedContent } from '@/server/content/published';
export const dynamic = 'force-dynamic';
export default async function Image() {
  const { profile } = await getPublishedContent();
  const metal = await readFile('public/media/metal/idle.webp');
  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        width: '100%',
        height: '100%',
        background: '#080808',
        color: '#f5f5f7',
        alignItems: 'center',
        padding: 56,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', fontSize: 72, width: 560 }}>
        {profile.greeting}
        <div style={{ fontSize: 32, color: '#a8c7fa', marginTop: 24 }}>{profile.roles.join(' · ')}</div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- Next ImageResponse requires an inline image */}
      <img
        alt=""
        width={520}
        height={520}
        src={
          'data:image/png;base64,' +
          (await (await import('sharp')).default(metal).png().toBuffer()).toString('base64')
        }
      />
    </div>,
    { width: 1200, height: 630 },
  );
}
