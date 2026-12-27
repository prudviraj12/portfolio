import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Camera,
  CylinderGeometry,
  DoubleSide,
  Group,
  HalfFloatType,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type DataTexture,
  type IUniform,
  type WebGLRenderer,
} from 'three';
import { BAY, bend, EYE, fall, LAMPS, SHORE, type Stand } from '@/features/projects/coaltrack-ai/drift';
import { seeded } from '@/lib/math';
import type { QualityTier } from '@/stage/store';
import { bayGeometry, looseEndGeometry, shellGeometry } from './geometry';
import {
  DUST_FRAGMENT,
  DUST_VERTEX,
  GLOW_FRAGMENT,
  GLOW_VERTEX,
  HEIGHT,
  LAMP_FRAGMENT,
  LAMP_VERTEX,
  LAST_CABLE,
  PARTS_FRAGMENT,
  PARTS_VERTEX,
  SHELL_FRAGMENT,
  SHELL_VERTEX,
  SLOPES,
  WATER_FRAGMENT,
  WATER_VERTEX,
} from './glsl';

/** Arches that are drawn, counted from the one behind the visitor. The haze hides the rest. */
const VISIBLE = 24;
const ROCK_SIDE = 1024;
/** Sharpness of the picture and number of samples at its edges. */
const DETAIL: Record<QualityTier, { scale: number; samples: number; mirror: number }> = {
  high: { scale: 0.8, samples: 4, mirror: 0.5 },
  medium: { scale: 0.86, samples: 4, mirror: 0.36 },
  low: { scale: 0.8, samples: 0, mirror: 0.3 },
};

function lampGeometry(): InstancedBufferGeometry {
  const parts: { geometry: BufferGeometry; glass: number }[] = [];
  const add = (geometry: BufferGeometry, glass: number, y = 0): void => {
    geometry.translate(0, y, 0);
    parts.push({ geometry: geometry.toNonIndexed(), glass });
    geometry.dispose();
  };
  add(new CylinderGeometry(0.105, 0.12, 0.07, 20), 0, 0.09);
  add(new CylinderGeometry(0.125, 0.125, 0.025, 20), 0, 0.045);
  const glass = new SphereGeometry(0.09, 18, 10);
  glass.scale(1, 1.25, 1);
  add(glass, 1, -0.01);
  for (const turn of [0, Math.PI / 2]) {
    const wire = new TorusGeometry(0.115, 0.007, 5, 16, Math.PI);
    wire.rotateZ(Math.PI);
    wire.scale(1, 1.25, 1);
    wire.rotateY(turn);
    add(wire, 0, 0.035);
  }
  const hoop = new TorusGeometry(0.108, 0.007, 5, 22);
  hoop.rotateX(Math.PI / 2);
  add(hoop, 0, -0.03);

  const total = parts.reduce((sum, { geometry }) => sum + geometry.attributes.position!.count, 0);
  const position = new Float32Array(total * 3);
  const normal = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  let at = 0;
  for (const { geometry, glass: lit } of parts) {
    position.set(geometry.attributes.position!.array, at * 3);
    normal.set(geometry.attributes.normal!.array, at * 3);
    uv.fill(lit, at * 2, (at + geometry.attributes.position!.count) * 2);
    at += geometry.attributes.position!.count;
    geometry.dispose();
  }
  const merged = new InstancedBufferGeometry();
  merged.setAttribute('position', new BufferAttribute(position, 3));
  merged.setAttribute('normal', new BufferAttribute(normal, 3));
  merged.setAttribute('uv', new BufferAttribute(uv, 2));
  merged.instanceCount = LAMPS;
  return merged;
}

function dustGeometry(count: number): BufferGeometry {
  const random = seeded(77);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from({ length: count * 3 }, random), 3));
  return geometry;
}

/** Straight strips across the water, so that it can follow the bend. */
function waterGeometry(): BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  const steps = 48;
  const from = SHORE - 1;
  for (let i = 0; i <= steps; i++) {
    const s = from + (i / steps) * 40;
    position.push(-2.7, s, 0, 2.7, s, 0);
    if (i < steps) {
      const a = i * 2;
      index.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(index);
  return geometry;
}

export interface DriftFrame {
  time: number;
  /** Size of the drawing buffer. */
  width: number;
  height: number;
  stand: Stand;
  /** Pointer in the window, -1 to 1, already weighted like a head that turns. */
  look: { x: number; y: number };
  helmet: number;
  /** Dust in the air, 0 to 1. */
  dust: number;
  tier: QualityTier;
}

/**
 * The drift from Level 4 to the water. It has its own wide lens, so it is drawn into a picture of its own which the scene
 * then lays behind the page. Rock, arches, boards, cables and rails repeat with every bay and take five draw calls.
 */
export function createDrift(noise: DataTexture) {
  const eye = new Matrix4();
  const shared: Record<string, IUniform> = {
    uNoise: { value: noise },
    uEye: { value: eye },
    uFrom: { value: new Vector3() },
    uLamps: { value: Array.from({ length: LAMPS }, () => new Vector3()) },
    uAim: { value: new Vector3(0, 0, -1) },
    uHelmet: { value: 0 },
    uHaze: { value: new Vector3(0.115, 0.082, 0.052) },
    uThick: { value: 0.055 },
    uMirror: { value: 0 },
    uTime: { value: 0 },
    uFirst: { value: 0 },
    uLens: { value: new Vector2(1, 1) },
    uPixels: { value: 900 },
  };
  const slopes = new WebGLRenderTarget(ROCK_SIDE, ROCK_SIDE, {
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: true,
    anisotropy: 8,
    depthBuffer: false,
    stencilBuffer: false,
  });
  const picture = new WebGLRenderTarget(8, 8, { type: HalfFloatType, samples: 4 });
  const mirror = new WebGLRenderTarget(8, 8, { type: HalfFloatType });

  const material = (
    name: string,
    vertexShader: string,
    fragmentShader: string,
    more: Record<string, IUniform> = {},
    light = false,
  ): ShaderMaterial =>
    new ShaderMaterial({
      name: `drift-${name}`,
      vertexShader,
      fragmentShader,
      uniforms: { ...shared, ...more },
      side: DoubleSide,
      toneMapped: false,
      ...(light ? { blending: AdditiveBlending, transparent: true, depthWrite: false } : {}),
    });

  const rock = { uRock: { value: slopes.texture } };
  const shell = new Mesh(
    shellGeometry(VISIBLE, 52, 5),
    material('shell', SHELL_VERTEX, SHELL_FRAGMENT, rock),
  );
  const parts = new Mesh(bayGeometry(VISIBLE), material('parts', PARTS_VERTEX, PARTS_FRAGMENT, rock));
  const loose = new Mesh(
    looseEndGeometry(),
    material('loose', PARTS_VERTEX, PARTS_FRAGMENT, { ...rock, uFirst: { value: LAST_CABLE } }),
  );
  const lamps = new Mesh(lampGeometry(), material('lamps', LAMP_VERTEX, LAMP_FRAGMENT));
  const flat = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(2, 2);
  flat.setAttribute('position', quad.getAttribute('position'));
  flat.setIndex(quad.getIndex());
  flat.instanceCount = LAMPS;
  const glows = new Mesh(flat, material('glow', GLOW_VERTEX, GLOW_FRAGMENT, {}, true));
  const dust = new Points(dustGeometry(520), material('dust', DUST_VERTEX, DUST_FRAGMENT, {}, true));
  const waterMaterial = material('water', WATER_VERTEX, WATER_FRAGMENT, {
    uReflection: { value: mirror.texture },
    uPicture: { value: new Vector2(1, 1) },
  });
  waterMaterial.transparent = true;
  const water = new Mesh(waterGeometry(), waterMaterial);
  water.renderOrder = 1;
  glows.renderOrder = 2;
  dust.renderOrder = 3;

  const place = new Scene();
  const walls = new Group();
  walls.add(shell, parts, loose, lamps, glows);
  place.add(walls, water, dust);
  place.traverse((node) => (node.frustumCulled = false));
  const none = new Camera();

  /* The rock is painted once, on the graphics card. */
  const rough = new WebGLRenderTarget(ROCK_SIDE, ROCK_SIDE, {
    type: HalfFloatType,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    depthBuffer: false,
    stencilBuffer: false,
  });
  const FULL = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const paint = (name: string, fragmentShader: string, uniforms: Record<string, IUniform>): Mesh => {
    const mesh = new Mesh(
      quad,
      new ShaderMaterial({
        name,
        vertexShader: FULL,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
      }),
    );
    mesh.frustumCulled = false;
    return mesh;
  };
  const height = paint('rock-height', HEIGHT, { uZero: { value: 0 } });
  const slope = paint('rock-slopes', SLOPES, {
    uHeight: { value: rough.texture },
    uTexel: { value: 1 / ROCK_SIDE },
  });
  const easel = new Scene();
  easel.add(height, slope);
  let painted = false;

  const camera = new PerspectiveCamera(60, 1.6, 0.12, 60);
  const target = new Vector3();
  const aim = shared.uAim!.value as Vector3;

  const drawTo = (gl: WebGLRenderer, to: WebGLRenderTarget, scene: Scene): void => {
    gl.setRenderTarget(to);
    gl.render(scene, none);
  };

  return {
    target: picture,
    texture: picture.texture,
    lamps: shared.uLamps!.value as Vector3[],
    scenes: [place, easel],
    none,
    render(gl: WebGLRenderer, frame: DriftFrame): void {
      const { stand, look, width, height: tall, tier } = frame;
      const before = gl.getRenderTarget();
      if (!painted) {
        painted = true;
        height.visible = true;
        slope.visible = false;
        drawTo(gl, rough, easel);
        height.visible = false;
        slope.visible = true;
        drawTo(gl, slopes, easel);
        rough.dispose();
      }

      const detail = DETAIL[tier];
      const w = Math.max(8, Math.round(width * detail.scale));
      const h = Math.max(8, Math.round(tall * detail.scale));
      if (picture.samples !== detail.samples) {
        picture.samples = detail.samples;
        picture.dispose();
      }
      if (picture.width !== w || picture.height !== h) picture.setSize(w, h);

      const aspect = width / tall;
      /* A tall window sees more roof and floor, not only a slit of the drift. */
      camera.fov = Math.min(78, Math.max(56, (2 * Math.atan(0.52 / aspect) * 180) / Math.PI));
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      /* The end of the drift is moved aside in the lens and not by turning, so upright arches stay upright. */
      const e = camera.projectionMatrix.elements;
      e[8] = -stand.x * (aspect > 1 ? 1 : 0.35);
      e[9] = -stand.y;

      const { s } = stand;
      const floor = -fall(s);
      camera.position.set(bend(s) + look.x * 0.16, floor + EYE + look.y * 0.08, -s);
      const ahead = s + 5;
      target.set(bend(ahead) + look.x * 0.35, -fall(ahead) + EYE - 0.1 + look.y * 0.18, -ahead);
      camera.lookAt(target);
      camera.updateMatrixWorld(true);
      eye.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

      (shared.uFrom!.value as Vector3).set(look.x * 0.16, EYE + look.y * 0.08, -s);
      /* The lamp shines through the point in the window that it follows. */
      aim
        .set(look.x, look.y, 0.5)
        .applyMatrix4(camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert());
      aim.applyMatrix4(camera.matrixWorld).sub(camera.position).normalize();
      /* Light is computed in the straight drift. */
      aim.x += ((bend(s + 3) - bend(s)) / 3) * aim.z;
      aim.y -= ((fall(s + 3) - fall(s)) / 3) * aim.z;
      aim.normalize();

      shared.uHelmet!.value = frame.helmet;
      shared.uTime!.value = frame.time % 3600;
      shared.uFirst!.value = Math.floor(s / BAY) - 1;
      shared.uThick!.value = 0.05 + frame.dust * 0.05;
      (shared.uLens!.value as Vector2).set(
        camera.projectionMatrix.elements[0]!,
        camera.projectionMatrix.elements[5]!,
      );
      shared.uPixels!.value = h;

      const wet = s > SHORE - 26;
      water.visible = wet;
      if (wet) {
        const mw = Math.max(8, Math.round(width * detail.mirror));
        const mh = Math.max(8, Math.round(tall * detail.mirror));
        if (mirror.width !== mw || mirror.height !== mh) mirror.setSize(mw, mh);
        shared.uMirror!.value = 1;
        water.visible = dust.visible = false;
        drawTo(gl, mirror, place);
        water.visible = dust.visible = true;
        shared.uMirror!.value = 0;
        (waterMaterial.uniforms.uPicture!.value as Vector2).set(w, h);
      }
      drawTo(gl, picture, place);
      gl.setRenderTarget(before);
    },
    dispose(): void {
      for (const mesh of [shell, parts, loose, lamps, glows, dust, water, height, slope]) {
        mesh.geometry.dispose();
        (mesh.material as ShaderMaterial).dispose();
      }
      for (const map of [slopes, rough, picture, mirror]) map.dispose();
    },
  };
}
export type Drift = ReturnType<typeof createDrift>;
