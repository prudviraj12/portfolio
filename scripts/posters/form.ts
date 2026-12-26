/**
 * Runs in Chrome, started by render.mjs. Draws one form with the site's own metal and light, so the still
 * images can never drift away from the live version.
 */
import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { MetalDirector } from '@/stage/metal/MetalDirector';
import type { ShapeId } from '@/stage/metal/glsl/shapes';
import { CAMERA } from '@/stage/runtime/frame';
import { STAGE_THEMES, type RouteKey } from '@/stage/themes';

export interface FormRequest {
  theme: RouteKey;
  shape?: ShapeId;
  /** Drawing size in pixels. */
  width: number;
  height: number;
  /** Centre of the form and the side of the square it fits into, as fractions of the height. */
  x?: number;
  y?: number;
  size?: number;
  rotation?: [number, number, number];
  /** Solid colour behind the form. Transparent when left out. */
  background?: string;
  ground?: number;
}

const canvas = document.createElement('canvas');
const renderer = new WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
});
const director = new MetalDirector(renderer, 'high');
director.calm = true;
const scene = new Scene();
scene.add(director.group);

async function draw(request: FormRequest): Promise<string> {
  const { theme, width, height } = request;
  const shape = request.shape ?? STAGE_THEMES[theme].shape;
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.setClearColor(request.background ?? '#000000', request.background ? 1 : 0);
  const camera = new PerspectiveCamera(CAMERA.fov, width / height, 0.1, 80);
  camera.position.z = CAMERA.distance;
  camera.updateMatrixWorld(true);
  const view = {
    width,
    height,
    bufferHeight: height,
    unitsPerPixel: (2 * Math.tan((CAMERA.fov * Math.PI) / 360) * CAMERA.distance) / height,
    life: 1,
  };
  const side = (request.size ?? 0.8) * height;
  const active = {
    rect: {
      x: (request.x ?? 0.5 * (width / height)) * height,
      y: (request.y ?? 0.5) * height,
      width: side,
      height: side,
    },
    anchor: {
      id: `${theme}-${shape}`,
      theme,
      shape,
      element: canvas,
      order: 0,
      ground: request.ground ?? 0,
      ...(request.rotation ? { rotation: request.rotation } : {}),
    },
    presence: 1,
  };
  director.setTheme(theme);
  await director.prepare(shape, camera);
  director.begin(shape, false);
  director.place(shape);
  /* Colours, tilt and floor ease towards their targets. A few hundred frames settle all of them. */
  for (let i = 0; i < 260; i++) director.update(1.3, 1 / 30, active, view, camera);
  renderer.render(scene, camera);
  return canvas.toDataURL('image/png');
}

declare global {
  interface Window {
    drawForm: typeof draw;
  }
}
window.drawForm = draw;
