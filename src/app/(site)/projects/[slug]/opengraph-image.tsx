import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { getPublishedContent } from '@/server/content/published';
import { routeKeyFromPath, STAGE_THEMES } from '@/stage/themes';
import { notFound } from 'next/navigation';
export const dynamic = 'force-dynamic';
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { projects, profile } = await getPublishedContent();
  const project = projects.find((p) => p.slug === slug);
  if (!project) notFound();
  const { shape, accent } = STAGE_THEMES[routeKeyFromPath('/projects/' + slug)];
  const image = await readFile('public/media/og/' + shape + '.png');
  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        position: 'relative',
        width: '100%',
        height: '100%',
        background: '#080808',
        color: '#fff',
        alignItems: 'center',
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- inline data for ImageResponse */}
      <img
        alt=""
        src={'data:image/png;base64,' + image.toString('base64')}
        width={1200}
        height={630}
        style={{ position: 'absolute', left: 300 }}
      />
      <div style={{ display: 'flex', flexDirection: 'column', paddingLeft: 60, width: 620, fontSize: 72 }}>
        <div style={{ display: 'flex', fontSize: 30, color: accent, marginBottom: 24 }}>
          {profile.displayName} / Projects
        </div>
        {project.name}
      </div>
    </div>,
    { width: 1200, height: 630 },
  );
}
