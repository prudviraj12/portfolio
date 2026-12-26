import {
  CanvasTexture,
  ImageBitmapLoader,
  LinearMipmapLinearFilter,
  Texture,
  type WebGLRenderer,
} from 'three';
import { ARTS, artSource, type Art } from '@/features/projects/digital-xerox/machine';
import { stageLoop } from '@/stage/hooks';

/** Pictures keep their CSS colours here. The paper shaders work in those too, so ink looks like ink on the page. */
function prepared<T extends Texture>(texture: T): T {
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function paintCover(ink: CanvasRenderingContext2D, width: number, height: number): void {
  ink.fillStyle = '#f3ead8';
  ink.fillRect(0, 0, width, height);
  const turn = 0.35;
  const cell = 15.5;
  ink.fillStyle = '#142a9c';
  for (let row = -50; row < 90; row++)
    for (let column = -10; column < 90; column++) {
      const x = (column * Math.cos(turn) - row * Math.sin(turn)) * cell;
      const y = (column * Math.sin(turn) + row * Math.cos(turn)) * cell;
      if (x < -20 || x > width + 20 || y < -20 || y > height + 20) continue;
      const tone = Math.min(1, Math.max(0, (x / width) * 0.62 + (y / height) * 1.15 - 0.72));
      if (tone < 0.004) continue;
      ink.beginPath();
      ink.arc(x, y, Math.sqrt(tone) * cell * 0.6, 0, Math.PI * 2);
      ink.fill();
    }
  ink.fillStyle = '#1d3fd1';
  ink.font = `640 ${height * 0.206}px ${getComputedStyle(document.body).fontFamily}`;
  ink.letterSpacing = `${-height * 0.0124}px`;
  ink.fillText('Order', width * 0.052, height * 0.205);
  ink.fillText('form', width * 0.052, height * 0.378);
}

/** The first page of the opening, set in the type of the site. Paint it again when that has arrived. */
export function drawCover(): { texture: CanvasTexture; repaint: () => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 1010;
  const ink = canvas.getContext('2d')!;
  const texture = prepared(new CanvasTexture(canvas));
  const repaint = (): void => {
    paintCover(ink, canvas.width, canvas.height);
    texture.needsUpdate = true;
  };
  repaint();
  return { texture, repaint };
}

/**
 * The sample pages. The one that is needed first is fetched first, the others follow one by one. They are decoded off
 * the main thread and sent to the GPU while nothing depends on them.
 */
export class ArtBox {
  private readonly pictures = new Map<Art, Texture>();
  private live = true;

  constructor(private readonly gl: WebGLRenderer) {}

  async load(first: Art): Promise<void> {
    const loader = new ImageBitmapLoader();
    loader.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    for (const art of [first, ...ARTS.filter((id) => id !== first)]) {
      try {
        const bitmap = await loader.loadAsync(artSource(art));
        if (!this.live) return bitmap.close();
        const texture = new Texture(bitmap);
        texture.flipY = false;
        this.gl.initTexture(prepared(texture));
        this.pictures.set(art, texture);
        stageLoop.poke();
      } catch {
        /* The page keeps showing the picture itself. */
      }
    }
  }

  get(art: Art): Texture | null {
    return this.pictures.get(art) ?? null;
  }

  dispose(): void {
    this.live = false;
    for (const texture of this.pictures.values()) {
      (texture.image as ImageBitmap | undefined)?.close?.();
      texture.dispose();
    }
    this.pictures.clear();
  }
}
