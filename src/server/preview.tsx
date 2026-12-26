import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import type { ShapeId } from '@/stage/metal/glsl/shapes';
import { STAGE_THEMES, type RouteKey } from '@/stage/themes';

export const PREVIEW_SIZE = { width: 1200, height: 630 };

/** The picture that messengers and social networks show for a link: a name, a line, and the metal of that page. */
export async function linkPreview({
  title,
  line,
  theme,
}: {
  title: string;
  line: string;
  theme: RouteKey;
}): Promise<ImageResponse> {
  const { shape, background, accent, quiet } = STAGE_THEMES[theme];
  const file = (...parts: string[]): string => path.join(process.cwd(), ...parts);
  const [metal, font] = await Promise.all([
    readFile(file('public/media/metal', `${shape satisfies ShapeId}.webp`)).then((data) =>
      sharp(data).png().toBuffer(),
    ),
    readFile(file('src/fonts/host-grotesk-latin-600.ttf')),
  ]);
  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        position: 'relative',
        width: '100%',
        height: '100%',
        background,
        color: '#f5f5f7',
        fontFamily: 'Host Grotesk',
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse needs the picture inline */}
      <img
        alt=""
        src={`data:image/png;base64,${metal.toString('base64')}`}
        width={640}
        height={640}
        style={{ position: 'absolute', right: -20, top: -5 }}
      />
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          width: 720,
          padding: '0 0 56px 60px',
        }}
      >
        <div style={{ fontSize: title.length > 14 ? 96 : 116, letterSpacing: '-0.055em', lineHeight: 0.95 }}>
          {title}
        </div>
        <div style={{ marginTop: 28, maxWidth: 560, fontSize: 32, lineHeight: 1.25, color: quiet ?? accent }}>
          {line}
        </div>
      </div>
    </div>,
    { ...PREVIEW_SIZE, fonts: [{ name: 'Host Grotesk', data: font, weight: 600, style: 'normal' }] },
  );
}
