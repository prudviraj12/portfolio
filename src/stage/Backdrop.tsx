'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  Camera,
  Color,
  HalfFloatType,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type IUniform,
  type WebGLRenderer,
} from 'three';
import { damp } from '@/lib/math';
import { keepPrograms, pointer, stageLoop, useCompiled, useStageFrame } from './hooks';
import { stageState } from './store';

/**
 * What every backdrop can use. Colours are ordinary CSS colours (sRGB, 0 to 1), so contrast with the text above them
 * can be judged and measured like anywhere else on the page.
 */
const KIT = /* glsl */ `
precision highp float;
uniform float uTime;        /* seconds. Stands still under reduced motion and when nobody is there */
uniform float uScroll;      /* scrolled distance in window heights */
uniform float uPage;        /* scrolled share of the page, 0 to 1 */
uniform vec2 uPointer;      /* smoothed pointer in the space of p */
uniform float uAspect;
uniform float uPixel;       /* one CSS pixel in the space of p */
uniform vec3 uBase;         /* background of the place */
uniform float uArrive;
varying vec2 vUv;

float sat(float x) { return clamp(x, 0.0, 1.0); }
mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float hash21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 hash22(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
/* Smooth value noise, 0 to 1. */
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + 1.0), f.x), f.y);
}
/* Two octaves. More are rarely seen and always paid for. */
float clouds(vec2 p) { return 0.67 * noise(p) + 0.33 * noise(rot2(0.6) * p * 2.1 + 7.3); }
/* An evenly thin line where d is 0. Width in CSS pixels. */
float stroke(float d, float width) { return 1.0 - smoothstep(width * 0.5 * uPixel, (width * 0.5 + 1.0) * uPixel, abs(d)); }
/* Soft round light. */
float pool(vec2 p, vec2 at, vec2 size) { vec2 q = (p - at) / size; return exp(-dot(q, q)); }
`;

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';
/** Hides the steps between neighbouring dark colours. */
const DITHER = 'gl_FragColor.rgb += (hash21(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) / 255.0;';
const QUAD = new PlaneGeometry(2, 2);

interface Props {
  /** Unique, for tools and for recognising the program. */
  name: string;
  /**
   * GLSL with `vec3 backdrop(vec2 uv, vec2 p)`. `uv` runs from 0 to 1 from the lower left. `p` has its origin in the
   * middle, reaches from -1 to 1 vertically and keeps its proportions. See `KIT` for what is available.
   */
  fragment: string;
  /** Own values. The object must stay the same; change `.value` in a frame callback. */
  uniforms?: Record<string, IUniform>;
  /** Share of the full resolution. Soft pictures without thin lines look the same at 0.5 and cost a quarter. */
  scale?: number;
}

function createBackdrop({ name, fragment, uniforms, scale = 1 }: Props) {
  const own = {
    uTime: { value: 0 },
    uScroll: { value: 0 },
    uPage: { value: 0 },
    uPointer: { value: new Vector2() },
    uAspect: { value: 1.6 },
    uPixel: { value: 0.002 },
    uBase: { value: new Vector3() },
    uArrive: { value: 0 },
  };
  const small = scale < 1;
  const painter = new ShaderMaterial({
    name: `backdrop:${name}`,
    vertexShader: VERTEX,
    fragmentShader: `${KIT}
${fragment}
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * vec2(uAspect, 1.0);
  gl_FragColor = vec4(mix(uBase, backdrop(vUv, p), uArrive), 1.0);
  ${small ? '' : DITHER}
}`,
    uniforms: { ...uniforms, ...own },
    depthTest: false,
    depthWrite: false,
  });
  const target = small
    ? new WebGLRenderTarget(8, 8, {
        type: HalfFloatType,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: false,
        stencilBuffer: false,
      })
    : null;
  const screen = target
    ? new ShaderMaterial({
        name: 'backdrop:enlarge',
        vertexShader: VERTEX,
        fragmentShader: `${KIT}
uniform sampler2D uPicture;
void main() {
  gl_FragColor = vec4(texture2D(uPicture, vUv).rgb, 1.0);
  ${DITHER}
}`,
        uniforms: { ...own, uPicture: { value: target.texture } },
        depthTest: false,
        depthWrite: false,
      })
    : painter;
  const mesh = new Mesh(QUAD, screen);
  mesh.frustumCulled = false;
  /* Before everything else that is solid. */
  mesh.renderOrder = -100;
  mesh.visible = false;

  const studio = new Scene();
  const eye = new Camera();
  if (target) {
    const quad = new Mesh(QUAD, painter);
    quad.frustumCulled = false;
    studio.add(quad);
  }
  return {
    mesh,
    own,
    /** Get the small picture ready. Resolves when it can be painted without a stall. */
    prepare(gl: WebGLRenderer): Promise<unknown> {
      if (!target) return Promise.resolve();
      const before = gl.getRenderTarget();
      gl.setRenderTarget(target);
      const compiled = gl.compileAsync(studio, eye);
      keepPrograms(gl, studio, eye, studio);
      gl.setRenderTarget(before);
      return compiled;
    },
    paint(gl: WebGLRenderer): void {
      if (!target) return;
      const { width, height } = gl.domElement;
      const w = Math.max(8, Math.round(width * scale));
      const h = Math.max(8, Math.round(height * scale));
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      const before = gl.getRenderTarget();
      gl.setRenderTarget(target);
      gl.render(studio, eye);
      gl.setRenderTarget(before);
    },
    dispose(): void {
      painter.dispose();
      screen.dispose();
      target?.dispose();
    },
  };
}

/**
 * The room behind a page: one full-window picture behind the metal and all objects of a scene, which changes with
 * scrolling, with the pointer and slowly by itself. It never asks for frames. A scene that wants it to move while the
 * page stands still keeps the loop going with `useContinuous`.
 */
export function Backdrop({ name, fragment, uniforms, scale }: Props) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const kit = useMemo(
    () => createBackdrop({ name, fragment, uniforms, scale }),
    [name, fragment, uniforms, scale],
  );
  const compiled = useCompiled(kit.mesh);
  const ready = useRef(false);
  const tone = useRef(new Color());

  useEffect(() => {
    let live = true;
    ready.current = false;
    kit
      .prepare(gl)
      .then(() => {
        if (!live) return;
        ready.current = true;
        stageLoop.poke(900);
      })
      .catch(() => {});
    return () => {
      live = false;
      kit.dispose();
    };
  }, [kit, gl]);

  useStageFrame(({ time, dt, width, height }) => {
    const { mesh, own } = kit;
    mesh.visible = compiled.current && ready.current;
    if (!mesh.visible) return;
    const calm = stageState().motion === 'reduced';
    const root = document.documentElement;
    own.uTime.value = calm ? 0 : time % 3600;
    own.uScroll.value = window.scrollY / height;
    own.uPage.value = window.scrollY / Math.max(root.scrollHeight - height, 1);
    own.uAspect.value = width / height;
    own.uPixel.value = 2 / height;
    own.uArrive.value = calm ? 1 : damp(own.uArrive.value, 1, 4, dt);
    const at = own.uPointer.value;
    const follows = !calm && pointer.fine && pointer.clientX >= 0;
    at.x = damp(at.x, follows ? (pointer.x * width) / height : 0, 3.2, dt);
    at.y = damp(at.y, follows ? pointer.y : 0, 3.2, dt);
    if (scene.background instanceof Color) {
      const { r, g, b } = tone.current.copy(scene.background).convertLinearToSRGB();
      own.uBase.value.set(r, g, b);
    }
    kit.paint(gl);
  });

  return <primitive object={kit.mesh} dispose={null} />;
}
