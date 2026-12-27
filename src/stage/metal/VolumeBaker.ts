import {
  ClampToEdgeWrapping,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  RedFormat,
  Scene,
  ShaderMaterial,
  WebGL3DRenderTarget,
  type Data3DTexture,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { Freezer } from './Freezer';
import { SDF_HELPERS, VOLUME_EXTENT } from './glsl/sdf';
import { SHAPES, type ShapeId } from './glsl/shapes';

const QUAD_VERTEX = /* glsl */ `
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const HEADER = /* glsl */ `
precision highp float;
precision highp sampler3D;
in vec2 vUv;
layout(location = 0) out highp vec4 outColor;
uniform float uLayer;
`;

export interface Volume {
  readonly texture: Texture;
  readonly id: string;
}

interface Slot {
  target: WebGL3DRenderTarget;
  id: string;
  ready: boolean;
  lastUsed: number;
}

/**
 * Turns silhouettes into small distance volumes on the GPU, and can freeze a half finished morph into
 * a new volume, so that the next morph starts from exactly what is on screen (see `Freezer`).
 */
export class VolumeBaker {
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly slots = new Map<string, Slot>();
  private readonly pending = new Map<string, Promise<Volume>>();
  private readonly freezes: [WebGL3DRenderTarget, WebGL3DRenderTarget];
  private readonly freezer: Freezer;
  private clock = 0;
  private disposed = false;

  constructor(
    private readonly renderer: WebGLRenderer,
    readonly size: number,
    private readonly capacity = 20,
  ) {
    this.quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial());
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.freezes = [this.createTarget(), this.createTarget()];
    this.freezer = new Freezer(renderer, size);
    this.freezer.prepare(this.freezes);
  }

  /** True when the context can render to half-float volumes. Callers fall back to SVG when it cannot. */
  static isSupported(renderer: WebGLRenderer): boolean {
    const gl = renderer.getContext();
    return Boolean(
      gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'),
    );
  }

  private createTarget(): WebGL3DRenderTarget {
    const target = new WebGL3DRenderTarget(this.size, this.size, this.size, {
      format: RedFormat,
      type: HalfFloatType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
    });
    const texture = target.texture as Data3DTexture;
    texture.wrapS = ClampToEdgeWrapping;
    texture.wrapT = ClampToEdgeWrapping;
    texture.wrapR = ClampToEdgeWrapping;
    return target;
  }

  private shapeMaterial(shape: ShapeId): ShaderMaterial {
    return new ShaderMaterial({
      name: `bake:${shape}`,
      glslVersion: GLSL3,
      vertexShader: QUAD_VERTEX,
      fragmentShader: `${HEADER}
${SDF_HELPERS}
${SHAPES[shape]}
void main() {
  vec3 p = (vec3(vUv, uLayer) - 0.5) * ${(VOLUME_EXTENT * 2).toFixed(4)};
  outColor = vec4(clamp(map(p), -1.0, 1.0), 0.0, 0.0, 1.0);
}`,
      uniforms: { uLayer: { value: 0 } },
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
  }

  private renderLayers(
    target: WebGL3DRenderTarget,
    material: ShaderMaterial,
    from: number,
    to: number,
  ): void {
    const { renderer } = this;
    const previousTarget = renderer.getRenderTarget();
    const previousLayer = renderer.getActiveCubeFace();
    const previousAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    this.quad.material = material;
    for (let z = from; z < to; z++) {
      material.uniforms.uLayer!.value = (z + 0.5) / this.size;
      renderer.setRenderTarget(target, z);
      renderer.render(this.scene, this.camera);
    }
    renderer.autoClear = previousAutoClear;
    renderer.setRenderTarget(previousTarget, previousLayer);
  }

  /** The volume when it is already on the GPU, otherwise null. Never blocks. */
  peek(shape: ShapeId): Volume | null {
    const slot = this.slots.get(shape);
    if (!slot?.ready) return null;
    slot.lastUsed = ++this.clock;
    return { texture: slot.target.texture, id: shape };
  }

  /** Bake immediately in this frame. Use for the very first shape only. */
  bakeNow(shape: ShapeId): Volume {
    const existing = this.peek(shape);
    if (existing) return existing;
    const slot = this.reserve(shape);
    const material = this.shapeMaterial(shape);
    this.renderLayers(slot.target, material, 0, this.size);
    material.dispose();
    slot.ready = true;
    return { texture: slot.target.texture, id: shape };
  }

  /** Compile without stalling, then spread the layers over several frames. */
  request(shape: ShapeId, layersPerFrame = 24): Promise<Volume> {
    const existing = this.peek(shape);
    if (existing) return Promise.resolve(existing);
    const running = this.pending.get(shape);
    if (running) return running;
    const job = this.run(shape, layersPerFrame).finally(() => this.pending.delete(shape));
    this.pending.set(shape, job);
    return job;
  }

  private async run(shape: ShapeId, layersPerFrame: number): Promise<Volume> {
    const material = this.shapeMaterial(shape);
    const slot = this.reserve(shape);
    /* A program is specific to where it draws. Compile for the volume, or it would be compiled again on use. */
    const { renderer } = this;
    const previousTarget = renderer.getRenderTarget();
    this.quad.material = material;
    renderer.setRenderTarget(slot.target, 0);
    const compiled = renderer.compileAsync(this.scene, this.camera);
    renderer.setRenderTarget(previousTarget);
    await compiled;
    for (let z = 0; z < this.size; z += layersPerFrame) {
      if (this.disposed) throw new Error('baker disposed');
      this.renderLayers(slot.target, material, z, Math.min(z + layersPerFrame, this.size));
      if (z + layersPerFrame < this.size) await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    material.dispose();
    slot.ready = true;
    return { texture: slot.target.texture, id: shape };
  }

  private reserve(shape: ShapeId): Slot {
    const current = this.slots.get(shape);
    if (current) return current;
    if (this.slots.size >= this.capacity) {
      let oldest: Slot | null = null;
      for (const slot of this.slots.values()) {
        if (slot.ready && (!oldest || slot.lastUsed < oldest.lastUsed)) oldest = slot;
      }
      if (oldest) {
        this.slots.delete(oldest.id);
        oldest.id = shape;
        oldest.ready = false;
        oldest.lastUsed = ++this.clock;
        this.slots.set(shape, oldest);
        return oldest;
      }
    }
    const slot: Slot = { target: this.createTarget(), id: shape, ready: false, lastUsed: ++this.clock };
    this.slots.set(shape, slot);
    return slot;
  }

  /** Everything an interruption needs, ready before the first one. */
  rehearse(): Promise<void> {
    const [target, source] = this.freezes;
    return this.freezer.rehearse(target, source.texture);
  }

  /** Freeze the blend currently on screen into a volume of its own. */
  freeze(
    a: Texture,
    b: Texture,
    mix: number,
    direction: { x: number; y: number; z: number },
    bridge: number,
  ): Volume {
    /* Write to whichever freeze target is not currently being read. */
    const [first, second] = this.freezes;
    const target = a === first.texture || b === first.texture ? second : first;
    this.freezer.run(target, a, b, mix, direction, bridge);
    return { texture: target.texture, id: 'freeze' };
  }

  get bytes(): number {
    return (this.slots.size + 2) * this.size ** 3 * 2;
  }

  dispose(): void {
    this.disposed = true;
    for (const slot of this.slots.values()) slot.target.dispose();
    for (const target of this.freezes) target.dispose();
    this.freezer.dispose();
    this.quad.geometry.dispose();
    this.slots.clear();
  }
}
