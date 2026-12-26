'use client';

import { Canvas, useThree } from '@react-three/fiber';
import { Component, lazy, Suspense, useEffect, useRef, type ComponentType, type ReactNode } from 'react';
import {
  ACESFilmicToneMapping,
  Color,
  Mesh,
  PlaneGeometry,
  setConsoleFunction,
  ShaderMaterial,
  Vector3,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';
import { damp } from '@/lib/math';
import { DOLLY, MetalDirector } from './metal/MetalDirector';
import { SHAPE_IDS, type ShapeId } from './metal/glsl/shapes';
import { linear, studioUniforms } from './metal/studioUniforms';
import { VolumeBaker } from './metal/VolumeBaker';
import { activeAnchor } from './runtime/anchors';
import { CAMERA, frameInfo } from './runtime/frame';
import { guessTier, pixelRatio, QualityGovernor } from './runtime/governor';
import { stageLoop, SWAY } from './runtime/loop';
import { attachPointer, pointer } from './runtime/pointer';
import { introSeen, rememberIntro, stage } from './runtime/stage';
import { loadScene, SCENES } from './scenes';
import { setStage, stageState, useStage } from './store';
import { PROJECT_KEYS, STAGE_THEMES, type RouteKey } from './themes';

/* React Three Fiber still creates the old clock object. The notice about it would hide real warnings. */
setConsoleFunction((type: 'log' | 'warn' | 'error', message: string, ...details: unknown[]) => {
  if (message.startsWith('THREE.Clock')) return;
  if (type === 'error') console.error(message, ...details);
  else if (type === 'warn') console.warn(message, ...details);
});

function rendererName(gl: WebGLRenderer): string {
  const context = gl.getContext();
  const info = context.getExtension('WEBGL_debug_renderer_info');
  return info ? String(context.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
}

const idle = (): Promise<void> =>
  new Promise((resolve) => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(() => resolve(), { timeout: 1200 });
    else setTimeout(resolve, 120);
  });

/** Dims the scene, but not the metal, while one route is exchanged for the next. */
function createVeil(): Mesh<PlaneGeometry, ShaderMaterial> {
  const veil = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      name: 'veil',
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
uniform vec3 uColor;
uniform float uAmount;
void main() {
  gl_FragColor = vec4(uColor, uAmount);
  #include <colorspace_fragment>
}`,
      uniforms: { uColor: { value: new Color() }, uAmount: { value: 0 } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  veil.frustumCulled = false;
  veil.renderOrder = 8;
  return veil;
}

function StageRuntime() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const advance = useThree((state) => state.advance);
  const setDpr = useThree((state) => state.setDpr);
  const motion = useStage((state) => state.motion);
  const route = useStage((state) => state.route);

  const directorRef = useRef<MetalDirector | null>(null);
  const governorRef = useRef<QualityGovernor | null>(null);

  useEffect(() => {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const context = gl.getContext();
    const giveUp = (reason: 'no-webgl' | 'failed'): void => {
      setStage({ mode: 'static', staticReason: reason, intro: 'done' });
      document.documentElement.dataset.stage = 'static';
    };
    /* Extensions must be enabled before the first volume is baked. */
    if (!VolumeBaker.isSupported(gl)) {
      giveUp('no-webgl');
      return;
    }
    const startTier = guessTier(rendererName(gl), coarse);
    /* Even frames matter more than many: a dedicated card may use a fast display, others draw every second one. */
    stageLoop.pace = { busy: 1000 / (startTier === 'high' ? 144 : 76), calm: 1000 / 62 };
    setStage({ tier: startTier });

    const director = new MetalDirector(gl, startTier);
    director.calm = stageState().motion === 'reduced';
    scene.add(director.group);
    const veil = createVeil();
    scene.add(veil);
    const background = new Color(STAGE_THEMES[stageState().route].background);
    const backgroundTarget = background.clone();
    const roomTarget = new Vector3();
    scene.background = background;

    const governor = new QualityGovernor(startTier, ({ scale, tier }) => {
      director.setTier(tier);
      if (stageState().tier !== tier) setStage({ tier });
      setDpr(pixelRatio(tier, coarse) * scale);
    });
    setDpr(pixelRatio(startTier, coarse));

    let cancelled = false;
    let stop: (() => void) | null = null;

    const lost = (event: Event): void => {
      event.preventDefault();
      giveUp('failed');
    };
    gl.domElement.addEventListener('webglcontextlost', lost);

    /** Runs once the first form is compiled. Everything before this point leaves the page untouched. */
    const run = (prepared: ShapeId): (() => void) => {
      directorRef.current = director;
      governorRef.current = governor;
      governor.enter(stageState().route);
      const start = stage.resting();
      const wantsIntro = stageState().route === 'home' && !director.calm && !introSeen();
      director.setTheme(start.theme);
      director.begin(wantsIntro ? 'drop' : prepared, true);
      stage.attach(director);
      if (wantsIntro) stage.playIntro();
      else {
        rememberIntro();
        setStage({ intro: 'done' });
        /* The visitor may have moved on while the first form was compiling. */
        director.morphTo(start.shape, 0.4);
      }

      const detachPointer = attachPointer();
      let lastBusy = 0;
      let parallaxX = 0;
      let parallaxY = 0;

      const removeFrame = stageLoop.add((time, dt) => {
        const width = window.innerWidth;
        const height = window.innerHeight;
        const buffer = gl.domElement.height;
        frameInfo.time = time;
        frameInfo.dt = dt;
        frameInfo.life = stageLoop.life;
        frameInfo.width = width;
        frameInfo.height = height;
        frameInfo.unitsPerPixel = (2 * Math.tan((CAMERA.fov * Math.PI) / 360) * CAMERA.distance) / height;

        const active = activeAnchor(width, height);
        const travel = stage.travel.value;
        director.travel = travel;
        const guest = active?.anchor.guest ?? false;
        director.pulse = guest ? null : stage.pulse;
        /* Whatever is leaving travels as whole metal. */
        director.dissolve = guest || stageState().phase === 'departing' ? null : stage.dissolve;
        stage.follow(active?.anchor ?? null);

        /* Window parallax: depth shifts with the pointer while the anchored plane stays put. */
        const calm = stageState().motion === 'reduced' || !pointer.fine;
        parallaxX = damp(parallaxX, calm ? 0 : pointer.x * 0.34, 3.4, dt);
        parallaxY = damp(parallaxY, calm ? 0 : pointer.y * 0.2, 3.4, dt);
        const at = director.transform.position;
        const dolly = travel * DOLLY;
        camera.position.set(
          parallaxX * (1 - dolly) + at.x * dolly,
          parallaxY * (1 - dolly) + at.y * dolly,
          CAMERA.distance * (1 - dolly),
        );
        camera.updateProjectionMatrix();
        const e = camera.projectionMatrix.elements;
        e[8] = (-e[0]! * parallaxX) / CAMERA.distance;
        e[9] = (-e[5]! * parallaxY) / CAMERA.distance;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        camera.updateMatrixWorld(true);

        const place = STAGE_THEMES[stageState().destination ?? stageState().route];
        const follow = 1 - Math.exp(-5 * dt);
        backgroundTarget.set(place.background);
        background.lerp(backgroundTarget, follow);
        /* The walls belong to the place and not to the form that is being previewed in it. */
        studioUniforms.uRoom.value.lerp(linear(place.room ?? '#000000', roomTarget), follow);
        const veilUniforms = veil.material.uniforms;
        (veilUniforms.uColor!.value as Color).copy(background);
        veilUniforms.uAmount!.value = Math.min(1, travel * 1.25);
        veil.visible = travel > 0.004;

        director.update(
          time,
          dt,
          active,
          {
            width,
            height,
            unitsPerPixel: frameInfo.unitsPerPixel,
            bufferHeight: buffer,
            life: stageLoop.life,
          },
          camera,
        );

        /* Idle motion needs frames only while the metal can be seen. */
        const live =
          stageState().motion === 'full' && active !== null && active.presence > 0 && director.metal.visible;
        stageLoop.hold(SWAY, live);
        if (director.elastic.busy) stageLoop.poke(120);

        const now = performance.now();
        if (stageLoop.busy && lastBusy > 0) governor.sample(now - lastBusy);
        lastBusy = stageLoop.busy ? now : 0;
        advance(time);
        if (gl.domElement.hasAttribute('data-sample')) performance.mark('pr:frame');
      });

      stageLoop.start();
      setStage({ mode: 'webgl', staticReason: null });
      document.documentElement.dataset.stage = 'webgl';

      const resize = (): void => {
        const { tier, scale } = governor.quality;
        const wanted = pixelRatio(tier, coarse) * scale;
        if (Math.abs(gl.getPixelRatio() - wanted) > 0.01) setDpr(wanted);
        stageLoop.touch();
      };
      const scroll = (): void => stageLoop.touch(260);
      const key = (): void => stageLoop.touch();
      const visibility = (): void => {
        lastBusy = 0;
        governor.forgive(30);
        if (!document.hidden) stageLoop.touch();
      };
      window.addEventListener('resize', resize, { passive: true });
      window.addEventListener('scroll', scroll, { passive: true });
      window.addEventListener('keydown', key, { passive: true });
      document.addEventListener('visibilitychange', visibility);

      /* Prepare the other forms while the visitor is reading. */
      const order = [
        prepared,
        'idle',
        'cube',
        'heart',
        'pr',
        'nodes',
        'trophy',
        'book',
        'brackets',
        'envelope',
      ] as const;
      const projects = PROJECT_KEYS.map((key) => STAGE_THEMES[key].shape);
      const wanted = [...new Set([...order, ...(startTier === 'low' ? [] : projects)])].filter((id) =>
        SHAPE_IDS.includes(id),
      );
      void director.warm(wanted, idle);

      return () => {
        removeFrame();
        stageLoop.hold(SWAY, false);
        stageLoop.stop();
        detachPointer();
        window.removeEventListener('resize', resize);
        window.removeEventListener('scroll', scroll);
        window.removeEventListener('keydown', key);
        document.removeEventListener('visibilitychange', visibility);
        stage.detach();
        directorRef.current = null;
      };
    };

    const first = stage.resting().shape;
    director
      .prepare(first, camera)
      .then(() => {
        if (!cancelled && !context.isContextLost()) stop = run(first);
      })
      .catch(() => {
        if (!cancelled) giveUp('failed');
      });

    return () => {
      cancelled = true;
      stop?.();
      gl.domElement.removeEventListener('webglcontextlost', lost);
      scene.remove(director.group, veil);
      veil.geometry.dispose();
      veil.material.dispose();
      if (!context.isContextLost()) director.dispose();
    };
  }, [gl, scene, camera, advance, setDpr]);

  useEffect(() => {
    if (directorRef.current) directorRef.current.calm = motion === 'reduced';
    stageLoop.poke();
  }, [motion]);

  useEffect(() => {
    governorRef.current?.enter(route);
  }, [route]);

  return null;
}

/** A broken scene must never take the page or the metal down with it. */
class SceneBoundary extends Component<{ children: ReactNode; name: string }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override componentDidCatch(error: unknown): void {
    /* Pages show their drawn version of the scene while this attribute is present. */
    document.documentElement.dataset.sceneFailed = this.props.name;
    console.error(`Scene "${this.props.name}" stopped`, error);
  }
  override componentWillUnmount(): void {
    if (document.documentElement.dataset.sceneFailed === this.props.name)
      delete document.documentElement.dataset.sceneFailed;
  }
  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

/** Code for a scene is requested the first time its route is shown, never before. */
const LAZY_SCENES: Partial<Record<RouteKey, ComponentType>> = Object.fromEntries(
  (Object.keys(SCENES) as RouteKey[]).map((key) => [key, lazy(() => loadScene(key)!)]),
);

function SceneSlot() {
  const route = useStage((state) => state.route);
  const Scene = LAZY_SCENES[route];
  if (!Scene) return null;
  return (
    <SceneBoundary key={route} name={route}>
      <Suspense fallback={null}>
        <Scene />
      </Suspense>
    </SceneBoundary>
  );
}

export default function StageCanvas({ eventSource }: { eventSource: HTMLElement }) {
  return (
    <Canvas
      frameloop="never"
      eventSource={eventSource}
      eventPrefix="client"
      camera={{ fov: CAMERA.fov, position: [0, 0, CAMERA.distance], near: 0.1, far: 80 }}
      gl={{ antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMapping = ACESFilmicToneMapping;
        gl.toneMappingExposure = 1;
        gl.debug.checkShaderErrors = process.env.NODE_ENV !== 'production';
      }}
      aria-hidden="true"
      tabIndex={-1}
    >
      <StageRuntime />
      <SceneSlot />
    </Canvas>
  );
}

export { studioUniforms };
