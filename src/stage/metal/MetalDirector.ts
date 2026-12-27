import {
  AddEquation,
  BackSide,
  BoxGeometry,
  CustomBlending,
  GLSL3,
  Group,
  HalfFloatType,
  Matrix3,
  Matrix4,
  Mesh,
  NearestFilter,
  NoBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Raycaster,
  RedFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { clamp, damp, smoothstep, Spring } from '@/lib/math';
import type { ActiveAnchor } from '../runtime/anchors';
import { pointer } from '../runtime/pointer';
import type { QualityTier } from '../store';
import { STAGE_THEMES, type RouteKey, type StageTheme } from '../themes';
import { GROUND_FRAGMENT, GROUND_VERTEX } from './glsl/ground';
import { METAL_FRAGMENT, METAL_VERTEX, SCOUT_FRAGMENT, SCOUT_TILE, SCOUT_VERTEX } from './glsl/metal';
import { VOLUME_EXTENT } from './glsl/sdf';
import type { ShapeId } from './glsl/shapes';
import { Elastic, type Touch } from './Elastic';
import { linear, studioUniforms } from './studioUniforms';
import { VolumeBaker } from './VolumeBaker';

/** What a tier may change at any moment. The size of the volumes is decided once, when the stage starts. */
interface Detail {
  steps: number;
  bounce: number;
  /** Split the light in reflections a little, as real glass and lacquer do. */
  spread: 0 | 1;
  ground: number;
}

const DETAIL: Record<QualityTier, Detail> = {
  high: { steps: 76, bounce: 20, spread: 1, ground: 14 },
  medium: { steps: 58, bounce: 14, spread: 0, ground: 9 },
  low: { steps: 44, bounce: 5, spread: 0, ground: 0 },
};
const VOLUMES: Record<QualityTier, { size: number; slots: number }> = {
  high: { size: 96, slots: 20 },
  medium: { size: 80, slots: 20 },
  low: { size: 64, slots: 9 },
};

export interface ViewMetrics {
  /** CSS pixels. */
  width: number;
  height: number;
  /** World units per CSS pixel on the plane through the subject. */
  unitsPerPixel: number;
  /** Drawing buffer height in pixels. */
  bufferHeight: number;
  /** 1 while the visitor is around, 0 when motion has come to rest without them. */
  life: number;
}

/** How much the metal grows while the visitor passes through it, and how far the camera moves in. */
const SWELL = 0.62;
export const DOLLY = 0.3;

/** Two-part heartbeat at a resting rate. */
export const heartbeat = (time: number, bpm = 68): number => {
  const p = (time * (bpm / 60)) % 1;
  const lub = Math.exp(-(((p - 0.08) / 0.045) ** 2));
  const dub = 0.62 * Math.exp(-(((p - 0.27) / 0.055) ** 2));
  return lub + dub;
};

/**
 * Owns the single piece of metal: which form it has, where it is and how it moves.
 *
 * Everything is expressed as a target that can change at any moment. Nothing here queues or stacks:
 * asking for another form half way through a change freezes what is on screen and continues from it.
 */
export class MetalDirector {
  readonly group = new Group();
  readonly metal: Mesh<BoxGeometry, ShaderMaterial>;
  readonly ground: Mesh<PlaneGeometry, ShaderMaterial>;
  /** Goes ahead of the metal and finds out where its rays may start. See `SCOUT_FRAGMENT`. */
  private readonly scout: Mesh<BoxGeometry, ShaderMaterial>;
  private readonly scouting = new Scene();
  private readonly scouted = new WebGLRenderTarget(8, 8, {
    format: RedFormat,
    type: HalfFloatType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: false,
    stencilBuffer: false,
  });
  readonly baker: VolumeBaker;
  /** How the metal gives way to the visitor and comes back. */
  readonly elastic = new Elastic();

  /** Form currently shown, or being changed into. */
  shape: ShapeId = 'drop';
  private from: ShapeId | 'freeze' = 'drop';
  private volumeA: Texture | null = null;
  private volumeB: Texture | null = null;
  private morph = 1;
  private morphSeconds = 0.5;
  private readonly morphDirection = new Vector3(0.6, 0.8, 0);
  private wanted: ShapeId | null = null;

  private theme: StageTheme = STAGE_THEMES.home;
  private readonly key = linear(STAGE_THEMES.home.light);
  private readonly fill = linear(STAGE_THEMES.home.fill);
  private readonly tint = linear(STAGE_THEMES.home.tint);
  private readonly keyTarget = this.key.clone();
  private readonly fillTarget = this.fill.clone();
  private readonly tintTarget = this.tint.clone();

  /** 1 while the form may sway and lean, 0 where the page uses it as a tool. */
  private loose = 1;
  /** Distance from the anchor. Decays to zero, so scrolling is followed exactly. */
  private readonly offsetX = new Spring(0, 9.5);
  private readonly offsetY = new Spring(0, 9.5);
  private readonly size = new Spring(0.0001, 9.5, 0.86);
  private readonly tiltX = new Spring(0, 12);
  private readonly tiltY = new Spring(0, 12);
  private readonly tiltZ = new Spring(0, 12);
  private readonly press_ = new Spring(0, 22, 0.42);
  private readonly bead = new Vector4(0, 0, 0, 0);
  private readonly touch: Touch = { at: [0, 0, 0], speed: [0, 0, 0], near: 0, drift: [0, 0, 0], held: false };
  /** The visitor holds the metal with a button or a finger. */
  private held = false;
  private swaying = 0;
  private presence = 0;
  private presenceTarget = 1;
  private peel = 0;
  private peelTarget = 0;
  /** Half the size of the place the metal stands in, in CSS pixels. */
  private gripPixels = 200;
  private groundLevel = 1;
  private guest = 0;
  /** Fades the metal out on pages that have no place for it. */
  private housed = 1;
  private swirl = 0;
  private rippleAge = -1;
  private anchorId: string | null = null;
  /** Adopt the next anchor without travelling to it. */
  private snapNext: 'place' | 'grow' | null = null;
  private readonly position = new Vector3();
  private readonly previous = new Vector3();
  private readonly raycaster = new Raycaster();
  private readonly ndc = new Vector2();
  private readonly inverse = new Matrix4();
  private readonly rotationOnly = new Matrix4();
  private readonly toLocal = new Matrix4();
  private readonly viewProjection = new Matrix4();
  private readonly scratch = new Vector3();
  private detail: Detail;

  /** Copied from the stage every frame. See `stage.pulse` and `stage.dissolve`. */
  pulse: ((time: number) => number) | null = null;
  dissolve: (() => number) | null = null;
  /** 0 to 1 while passing through the metal between routes. */
  travel = 0;
  calm = false;

  constructor(
    private readonly renderer: WebGLRenderer,
    tier: QualityTier,
  ) {
    this.detail = DETAIL[tier];
    this.baker = new VolumeBaker(renderer, VOLUMES[tier].size, VOLUMES[tier].slots);

    const field = {
      uVolA: { value: null as Texture | null },
      uVolB: { value: null as Texture | null },
      uMix: { value: 0 },
      uMorphDir: { value: this.morphDirection },
      uBridge: { value: 0.5 },
      uTime: { value: 0 },
      uWobble: { value: 0.008 },
      uSwirl: { value: 0 },
      uBent: { value: 0 },
      uPointer: { value: this.bead },
      uFlick: { value: new Vector3() },
      uLag: { value: new Vector3() },
      uTwist: { value: 0 },
      uCut: { value: new Vector4(0, 1, 0, 0) },
      uNeck: { value: new Vector3() },
      uRipple: { value: new Vector4(0, 0, 0, -1) },
      uPulse: { value: 0 },
    };

    const sight = {
      uCamLocal: { value: new Vector3() },
      uPixel: { value: 0.001 },
      uReach: { value: VOLUME_EXTENT },
    };
    this.metal = new Mesh(
      new BoxGeometry(2, 2, 2),
      new ShaderMaterial({
        name: 'liquid-metal',
        glslVersion: GLSL3,
        vertexShader: METAL_VERTEX,
        fragmentShader: METAL_FRAGMENT,
        side: BackSide,
        transparent: true,
        depthWrite: true,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        blendSrcAlpha: OneFactor,
        blendDstAlpha: OneMinusSrcAlphaFactor,
        uniforms: {
          ...field,
          ...studioUniforms,
          ...sight,
          uScout: { value: this.scouted.texture },
          uModel: { value: new Matrix4() },
          uNormalToWorld: { value: new Matrix3() },
          uViewProjection: { value: this.viewProjection },
          uOpacity: { value: 1 },
          uPeel: { value: 0 },
          uTint: { value: this.tint },
          uRough: { value: 0.03 },
          uSteps: { value: this.detail.steps },
          uBounceSteps: { value: this.detail.bounce },
          uSpread: { value: this.detail.spread },
          uGlow: { value: 1.6 },
        },
      }),
    );
    this.metal.frustumCulled = false;
    this.metal.renderOrder = 10;

    this.scout = new Mesh(
      this.metal.geometry,
      new ShaderMaterial({
        name: 'scout',
        glslVersion: GLSL3,
        vertexShader: SCOUT_VERTEX,
        fragmentShader: SCOUT_FRAGMENT,
        side: BackSide,
        depthTest: false,
        depthWrite: false,
        blending: NoBlending,
        uniforms: { ...field, ...sight, uFit: { value: new Vector2(1, 1) } },
      }),
    );
    this.scout.frustumCulled = false;
    this.scouting.add(this.scout);
    /* It copies its place from the metal. */
    this.scouting.matrixWorldAutoUpdate = false;

    this.ground = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        name: 'ground',
        glslVersion: GLSL3,
        vertexShader: GROUND_VERTEX,
        fragmentShader: GROUND_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: OneFactor,
        uniforms: {
          ...field,
          ...studioUniforms,
          uWorldToMetal: { value: this.inverse },
          uMetalScale: { value: 1 },
          uGround: { value: 1 },
          uGroundSteps: { value: this.detail.ground },
        },
      }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.frustumCulled = false;
    this.ground.renderOrder = 1;
    this.group.add(this.ground, this.metal);
    this.group.visible = false;
  }

  /** Compile and bake what the first frame needs, on the driver's own threads. The page stays responsive. */
  async prepare(shape: ShapeId, camera: PerspectiveCamera): Promise<void> {
    const { renderer } = this;
    /* A program belongs to the kind of target it draws to, so the scout is compiled for its own. */
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.scouted);
    const scout = renderer.compileAsync(this.scouting, camera);
    renderer.setRenderTarget(before);
    await Promise.all([
      this.baker.request(shape, 48),
      scout,
      renderer.compileAsync(this.group, camera),
      this.baker.rehearse(),
    ]);
  }

  /** Show the first form. Instant when it was prepared. */
  begin(shape: ShapeId, scaleFromZero: boolean): void {
    const volume = this.baker.bakeNow(shape);
    this.shape = shape;
    this.from = shape;
    this.volumeA = volume.texture;
    this.volumeB = volume.texture;
    this.morph = 1;
    if (!scaleFromZero) this.size.snap(1);
    this.group.visible = true;
  }

  /** Change form. Safe to call at any time, any number of times. */
  morphTo(shape: ShapeId, seconds = 0.5): void {
    if (shape === this.shape) {
      this.wanted = null;
      return;
    }
    const volume = this.baker.peek(shape);
    if (!volume) {
      this.wanted = shape;
      this.baker
        .request(shape)
        .then(() => {
          if (this.wanted === shape) this.morphTo(shape, seconds);
        })
        .catch(() => {});
      return;
    }
    this.wanted = null;

    if (this.calm) this.elastic.still();
    else this.elastic.startle(pointer.vx < 0 ? -1 : 1);

    if (this.morph < 1 && shape === this.from) {
      /* Turning back: the blend is symmetric, so swapping ends reverses it exactly. */
      const a = this.volumeA;
      this.volumeA = this.volumeB;
      this.volumeB = a;
      this.from = this.shape;
      this.shape = shape;
      this.morph = 1 - this.morph;
      this.morphDirection.negate();
      this.morphSeconds = seconds;
      /* Reversed before the first frame: there is nothing left to play. */
      if (this.morph >= 1) this.settleForm();
      return;
    }
    if (this.morph < 1 && this.volumeA && this.volumeB) {
      const frozen = this.baker.freeze(this.volumeA, this.volumeB, this.morph, this.morphDirection, 0.5);
      this.volumeA = frozen.texture;
      this.from = 'freeze';
    } else {
      this.volumeA = this.volumeB;
      this.from = this.shape;
    }
    this.volumeB = volume.texture;
    this.shape = shape;
    this.morph = 0;
    this.morphSeconds = seconds;
    /* Let the change sweep from wherever the pointer or travel came from. */
    this.morphDirection.set(pointer.x * 0.6 - 0.2, 0.8, 0.25).normalize();
  }

  /** The change is complete. The finished form becomes the start of the next one. */
  private settleForm(): void {
    this.volumeA = this.volumeB;
    this.from = this.shape;
  }

  setTheme(key: RouteKey): void {
    this.theme = STAGE_THEMES[key];
    linear(this.theme.light, this.keyTarget);
    linear(this.theme.fill, this.fillTarget);
    linear(this.theme.tint, this.tintTarget);
  }

  /** Show or hide the metal. `peel` dissolves the skin, `cut` swaps within one frame. */
  setPresence(visible: boolean, how: 'fade' | 'peel' | 'cut' = 'fade'): void {
    this.presenceTarget = visible ? 1 : 0;
    if (how === 'cut') {
      this.presence = this.presenceTarget;
      this.peel = 0;
      this.peelTarget = 0;
    } else if (how === 'peel') {
      this.peelTarget = visible ? 0 : 1;
      if (!visible) this.presenceTarget = 1;
    } else {
      this.peelTarget = 0;
    }
  }

  /** Tactile response to a press. */
  press(): void {
    if (this.calm) return;
    this.press_.velocity -= 0.75;
  }

  /** The visitor takes hold of the metal, or lets go of it. What it was doing carries on from there. */
  hold(on: boolean): void {
    this.held = on;
  }

  /** Turn by hand. Distances in CSS pixels, `seconds` since the last movement. */
  turn(dx: number, dy: number, seconds: number): void {
    const { elastic } = this;
    const reach = Math.max(this.gripPixels, 80);
    elastic.drag((dx / reach) * 1.25, (dy / reach) * 0.95, seconds);
    if (this.calm) elastic.yawSpeed = elastic.pitchSpeed = 0;
  }

  /** Part the metal where the pointer is. It finds its way back together. */
  split(): void {
    if (this.calm) return;
    const { x, y, z } = this.bead;
    const axis: [number, number, number] = [0.35, 0.94, 0.1];
    this.elastic.cut(axis, x * axis[0] + y * axis[1] + z * axis[2], 0.85);
  }

  ripple(): void {
    if (this.calm) return;
    this.rippleAge = 0;
    const r = this.metal.material.uniforms.uRipple!.value as Vector4;
    r.set(this.bead.x, this.bead.y, this.bead.z, 0);
  }

  /**
   * Appear at the next active anchor in the given form, as if the metal had always been there.
   * `grow` starts from nothing. Used when a scene hands its own object back to the metal.
   */
  place(shape: ShapeId, how: 'place' | 'grow' = 'place'): void {
    const volume = this.baker.peek(shape) ?? this.baker.bakeNow(shape);
    this.wanted = null;
    this.shape = shape;
    this.from = shape;
    this.volumeA = volume.texture;
    this.volumeB = volume.texture;
    this.morph = 1;
    this.snapNext = how;
  }

  get morphing(): boolean {
    return this.morph < 1 || this.wanted !== null;
  }

  get transform(): { position: Vector3; scale: number; rotation: Vector3 } {
    const { x, y, z } = this.metal.rotation;
    return {
      position: this.position,
      scale: this.metal.scale.x,
      rotation: this.scratch.set(x, y, z).clone(),
    };
  }

  /** Where the line of sight through the pointer meets the plane at this depth. */
  private pointerOn(camera: PerspectiveCamera, depth: number, out: Vector3): Vector3 {
    this.raycaster.setFromCamera(this.ndc.set(pointer.x, pointer.y), camera);
    const { origin, direction } = this.raycaster.ray;
    return out
      .copy(direction)
      .multiplyScalar((depth - origin.z) / direction.z)
      .add(origin);
  }

  /** The same place in the metal's own space, a little in front of its middle. */
  private pointerIn(camera: PerspectiveCamera, out: Vector3): Vector3 {
    return this.pointerOn(camera, this.position.z + 0.42 * this.metal.scale.x, out)
      .applyMatrix4(this.inverse)
      .clampLength(0, VOLUME_EXTENT * 0.84);
  }

  /** Translate what the pointer and the page do into the metal's own space. */
  private feel(active: ActiveAnchor | null, camera: PerspectiveCamera, dt: number): void {
    const { touch } = this;
    const scale = Math.max(this.metal.scale.x, 0.05);
    const now = performance.now();
    const present = active !== null && pointer.clientX >= 0 && (pointer.fine || this.held);
    touch.held = this.held && present;
    touch.near = 0;
    this.toLocal.extractRotation(this.metal.matrixWorld).transpose();
    if (present) {
      const { rect } = active;
      const radius = Math.max(Math.min(rect.width, rect.height) / 2, 1);
      const distance = Math.hypot(pointer.clientX - rect.x, pointer.clientY - rect.y) / radius;
      const rested = (now - pointer.lastMove) / 1000;
      touch.near = touch.held ? 1 : clamp((1.45 - distance) / 0.55) * clamp(3 - rested) * this.loose;
      const local = this.pointerIn(camera, this.scratch);
      touch.at = [local.x, local.y, local.z];
      /* Pixels per second, as forms per second. A pointer that has stopped sends no event about it. */
      const moving = now - pointer.lastMove < 70 ? 1 / (radius * 1.05) : 0;
      this.scratch.set(pointer.vx * moving, -pointer.vy * moving, 0).applyMatrix4(this.toLocal);
      touch.speed = [this.scratch.x, this.scratch.y, this.scratch.z];
    }
    this.scratch
      .copy(this.position)
      .sub(this.previous)
      .multiplyScalar(this.loose / (scale * Math.max(dt, 1 / 240)))
      .applyMatrix4(this.toLocal);
    touch.drift = [this.scratch.x, this.scratch.y, this.scratch.z];
  }

  /**
   * Passing through, the metal grows towards the visitor. A large form may leave the window on all sides,
   * but a small one close to an edge would only look cut off, so it is led inwards.
   */
  private guide(view: ViewMetrics): void {
    if (this.travel <= 0) return;
    const halfWidth = (view.width * view.unitsPerPixel) / 2;
    const halfHeight = (view.height * view.unitsPerPixel) / 2;
    /* Forms reach a little beyond their unit size, more so while they are being twisted. */
    const reach = (this.size.value * 1.3 * (1 + SWELL * this.travel)) / (1 - DOLLY * this.travel);
    const amount = 1 - smoothstep(0.85, 1.25, reach / Math.min(halfWidth, halfHeight));
    const limitX = Math.max(0, halfWidth - reach);
    const limitY = Math.max(0, halfHeight - reach);
    this.position.x += (clamp(this.position.x, -limitX, limitX) - this.position.x) * amount;
    this.position.y += (clamp(this.position.y, -limitY, limitY) - this.position.y) * amount;
  }

  update(
    time: number,
    dt: number,
    active: ActiveAnchor | null,
    view: ViewMetrics,
    camera: PerspectiveCamera,
  ): void {
    const material = this.metal.material;
    const u = material.uniforms;
    const upp = view.unitsPerPixel;

    /* Where the page wants the metal. */
    if (active) {
      const { rect, anchor } = active;
      const targetX = (rect.x - view.width / 2) * upp;
      const targetY = -(rect.y - view.height / 2) * upp;
      const targetSize =
        ((Math.min(rect.width, rect.height) * upp) / 2.1) * this.theme.weight * (anchor.scale ?? 1);
      this.gripPixels = Math.min(rect.width, rect.height) / 2;
      this.previous.copy(this.position);
      const jumps = this.snapNext !== null || this.anchorId === null;
      if (this.snapNext) {
        this.offsetX.snap(0);
        this.offsetY.snap(0);
        this.size.snap(this.snapNext === 'grow' ? 0.0001 : targetSize);
        const pose = anchor.rotation ?? this.theme.rotation;
        this.tiltX.snap(pose[0]);
        this.tiltY.snap(pose[1]);
        this.tiltZ.snap(pose[2]);
        this.snapNext = null;
        this.anchorId = anchor.id;
      }
      if (anchor.id !== this.anchorId) {
        if (this.anchorId !== null || this.position.lengthSq() > 0) {
          /* Coming from far outside the window, start just beyond its edge. */
          const reachX = view.width * upp * 1.1;
          const reachY = view.height * upp * 1.1;
          this.offsetX.value = clamp(this.position.x - targetX, -reachX, reachX);
          this.offsetY.value = clamp(this.position.y - targetY, -reachY, reachY);
          if (this.calm) {
            this.offsetX.snap(0);
            this.offsetY.snap(0);
          }
        }
        this.anchorId = anchor.id;
      }
      const x = targetX + this.offsetX.step(0, dt);
      const y = targetY + this.offsetY.step(0, dt);
      this.position.set(x, y, 0);
      this.guide(view);
      if (jumps) this.previous.copy(this.position);
      if (this.calm) this.size.snap(targetSize);
      else this.size.step(targetSize, dt);
    }

    /* Form. */
    if (this.morph < 1) {
      this.morph = this.calm ? 1 : Math.min(1, this.morph + dt / Math.max(this.morphSeconds, 0.05));
      if (this.morph >= 1) this.settleForm();
    }
    const eased = this.morph >= 1 ? 1 : 1 - (1 - this.morph) ** 1.7;

    /* Light and colour follow the destination. */
    const blend = 1 - Math.exp(-13 * dt);
    this.key.lerp(this.keyTarget, blend);
    this.fill.lerp(this.fillTarget, blend);
    this.tint.lerp(this.tintTarget, blend);
    studioUniforms.uKey.value.copy(this.key);
    studioUniforms.uFill.value.copy(this.fill);
    studioUniforms.uKeyGain.value = damp(studioUniforms.uKeyGain.value, this.theme.gain, 12, dt);
    const drift = this.calm ? 0 : 1;
    studioUniforms.uLightShift.value.set(
      damp(
        studioUniforms.uLightShift.value.x,
        pointer.x * 0.55 + Math.sin(time * 0.21) * 0.35 * drift,
        3,
        dt,
      ),
      damp(
        studioUniforms.uLightShift.value.y,
        pointer.y * -0.3 + Math.cos(time * 0.17) * 0.25 * drift,
        3,
        dt,
      ),
    );

    /* Orientation: resting pose, what the hand did, idle motion, and a lean towards the pointer. */
    const pose = active?.anchor.rotation ?? this.theme.rotation;
    const idle = this.theme.motion;
    this.loose = damp(this.loose, active?.anchor.steady ? 0 : 1, 6, dt);
    const { elastic } = this;
    if (!this.calm) {
      this.feel(active, camera, dt);
      const spins = idle.kind === 'spin' && this.loose > 0.5;
      elastic.update(this.touch, dt, spins ? idle.speed : null, this.morph < 1, view.life);
      this.swaying = damp(this.swaying, idle.kind === 'sway' ? idle.amount : 0, 5, dt);
    }
    const sway = this.calm ? 0 : Math.sin(time * idle.speed) * this.swaying * this.loose;
    /* While it is held or spinning from the hand, leaning would only fight against that. */
    const leans =
      this.calm || this.held ? 0 : this.loose * (1 - smoothstep(0.5, 3, Math.abs(elastic.yawSpeed)));
    this.tiltX.step(pose[0] + pointer.y * -0.17 * leans, dt);
    this.tiltY.step(pose[1] + pointer.x * 0.3 * leans, dt);
    this.tiltZ.step(pose[2], dt);
    this.press_.step(0, dt);

    /* Speed twists and stretches the metal. */
    const speed = Math.hypot(this.offsetX.velocity, this.offsetY.velocity);
    const swirlTarget = this.calm ? 0 : clamp(this.offsetX.velocity * 0.05, -0.7, 0.7) + this.travel * 0.9;
    this.swirl = damp(this.swirl, swirlTarget, 9, dt);
    const press = this.press_.value;
    const scale = Math.max(this.size.value, 0.0001) * (1 + press * 0.55 + this.travel * SWELL);

    this.metal.position.copy(this.position);
    this.metal.rotation.set(
      this.tiltX.value + elastic.pitch,
      this.tiltY.value + elastic.yaw + sway,
      this.tiltZ.value,
    );
    this.metal.scale.setScalar(scale);
    this.metal.updateMatrixWorld(true);

    /* Visibility. */
    this.presence = damp(this.presence, this.presenceTarget, 11, dt);
    /* Another object may have taken over from the metal, but not here. */
    const guest = active?.anchor.guest ?? false;
    this.guest = damp(this.guest, guest ? 1 : 0, 9, dt);
    this.peel = this.dissolve
      ? clamp(this.dissolve())
      : damp(this.peel, guest ? 0 : this.peelTarget, 4.2, dt);
    const hidden = active?.anchor.hidden?.() ?? false;
    this.housed = damp(this.housed, active ? 1 : 0, 8, dt);
    const opacity = hidden ? 0 : Math.max(this.presence, this.guest) * this.housed;
    this.metal.visible = opacity > 0.004 && this.peel < 0.985 && scale > 0.002;

    /* Matrices the ray marcher needs. */
    this.inverse.copy(this.metal.matrixWorld).invert();
    (u.uCamLocal!.value as Vector3).copy(camera.position).applyMatrix4(this.inverse);
    (u.uModel!.value as Matrix4).copy(this.metal.matrixWorld);
    this.rotationOnly.extractRotation(this.metal.matrixWorld);
    u.uNormalToWorld!.value.setFromMatrix4(this.rotationOnly);
    this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    u.uPixel!.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / view.bufferHeight;

    /* The pointer in the metal's own space, now that the metal is where it will be drawn. */
    if (active && pointer.clientX >= 0) {
      const local = this.pointerIn(camera, this.scratch);
      const follow = this.touch.near > 0.02 && this.bead.w === 0 ? 1 : 1 - Math.exp(-24 * dt);
      this.bead.x += (local.x - this.bead.x) * follow;
      this.bead.y += (local.y - this.bead.y) * follow;
      this.bead.z += (local.z - this.bead.z) * follow;
    }
    const bent = !this.calm && elastic.bent;
    this.bead.w = bent ? elastic.pull.value : 0;
    u.uBent!.value = bent ? 1 : 0;
    u.uReach!.value = bent ? VOLUME_EXTENT * 1.16 : VOLUME_EXTENT;
    if (bent) {
      (u.uFlick!.value as Vector3).fromArray(elastic.flick);
      (u.uLag!.value as Vector3).fromArray(elastic.lag);
      u.uTwist!.value = elastic.twist;
      const [ax, ay, az] = elastic.axis;
      (u.uCut!.value as Vector4).set(ax, ay, az, elastic.opening);
      (u.uNeck!.value as Vector3).set(elastic.cutAt, elastic.thinning, elastic.cutTurn);
    }
    /* A small light travels with the pointer, a little in front of the form. */
    const lamp = studioUniforms.uLamp.value;
    if (this.touch.near > 0) {
      const world = this.pointerOn(camera, this.position.z + 1.1 * scale, this.scratch).sub(this.position);
      world.normalize();
      const follow = 1 - Math.exp(-16 * dt);
      lamp.x += (world.x - lamp.x) * follow;
      lamp.y += (world.y - lamp.y) * follow;
      lamp.z += (world.z - lamp.z) * follow;
    }
    lamp.w = damp(lamp.w, this.calm ? 0 : this.touch.near * 1.5, 9, dt);

    if (this.rippleAge >= 0) {
      this.rippleAge += dt;
      if (this.rippleAge > 1.9) this.rippleAge = -1;
    }
    (u.uRipple!.value as Vector4).w = this.rippleAge;

    u.uVolA!.value = this.volumeA;
    u.uVolB!.value = this.volumeB;
    u.uMix!.value = this.morph >= 1 ? 0 : eased;
    u.uTime!.value = this.calm ? 1.3 : time % 1000;
    u.uSwirl!.value = this.swirl;
    u.uWobble!.value = this.calm ? 0 : 0.0075 + clamp(speed * 0.004, 0, 0.02) + this.travel * 0.02;
    u.uPulse!.value = (this.pulse && !this.calm ? this.pulse(time) : 0) + press * 0.04;
    u.uOpacity!.value = opacity;
    u.uPeel!.value = this.peel;
    u.uRough!.value = damp(u.uRough!.value as number, this.theme.roughness, 6, dt);

    /* Floor. */
    this.groundLevel = damp(this.groundLevel, active?.anchor.ground ?? 1, 7, dt);
    const g = this.ground.material.uniforms;
    const groundOpacity = this.groundLevel * opacity * (1 - this.travel) * (1 - this.peel);
    this.ground.visible = this.detail.ground > 0 && groundOpacity > 0.01;
    if (this.ground.visible) {
      this.ground.position.set(this.position.x, this.position.y - 1.2 * this.size.value, 0);
      this.ground.scale.setScalar(this.size.value * 2.5);
      g.uMetalScale!.value = scale;
      g.uGround!.value = groundOpacity;
      /* The field uniforms are the same objects as the metal's, so nothing needs copying. */
      g.uGroundSteps!.value = this.detail.ground;
    }
    if (this.metal.visible) this.explore(camera);
  }

  /** Send the scouts ahead. Costs about as much as sixty thousand pixels, and saves half of all the work after it. */
  private explore(camera: PerspectiveCamera): void {
    const { renderer, scout, scouted } = this;
    const { width, height } = renderer.domElement;
    const columns = Math.max(1, Math.ceil(width / SCOUT_TILE));
    const rows = Math.max(1, Math.ceil(height / SCOUT_TILE));
    if (scouted.width !== columns || scouted.height !== rows) scouted.setSize(columns, rows);
    (scout.material.uniforms.uFit!.value as Vector2).set(
      width / (columns * SCOUT_TILE),
      height / (rows * SCOUT_TILE),
    );
    scout.matrixWorld.copy(this.metal.matrixWorld);
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(scouted);
    renderer.render(this.scouting, camera);
    renderer.setRenderTarget(before);
  }

  /** Swap level of detail. Costs nothing, so it can happen at any moment. */
  setTier(tier: QualityTier): void {
    this.detail = DETAIL[tier];
    const u = this.metal.material.uniforms;
    u.uSteps!.value = this.detail.steps;
    u.uBounceSteps!.value = this.detail.bounce;
    u.uSpread!.value = this.detail.spread;
  }

  /** Prepare forms ahead of time, in idle moments, so previews start instantly. */
  async warm(shapes: readonly ShapeId[], idle: () => Promise<void>): Promise<void> {
    const waiting = shapes.filter((shape) => !this.baker.peek(shape));
    /* The driver compiles on several threads, so two at a time finish in little more than half the time. */
    const work = async (): Promise<void> => {
      for (let shape = waiting.shift(); shape; shape = waiting.shift()) {
        await idle();
        await this.baker.request(shape, 16);
      }
    };
    await Promise.all([work(), work()]).catch(() => {});
  }

  dispose(): void {
    this.baker.dispose();
    this.metal.geometry.dispose();
    this.metal.material.dispose();
    this.scout.material.dispose();
    this.scouted.dispose();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
  }
}
