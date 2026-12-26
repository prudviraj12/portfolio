'use client';

import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  CanvasTexture,
  ClampToEdgeWrapping,
  LinearFilter,
  Mesh,
  NoColorSpace,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  Vector3,
} from 'three';
import { wave } from '@/features/projects/opd-triage/trace';
import { clamp, smoothstep } from '@/lib/math';
import { getProgress, placeOf, readRect, stage, useCompiled, useStageFrame } from '@/stage/hooks';
import { heartbeat } from '@/stage/metal/MetalDirector';
import { linear } from '@/stage/metal/studioUniforms';
import { stageState } from '@/stage/store';

const BPM = 62;
/** Room around the curve for its glow, in pixels. */
const MARGIN = 34;
const DIP = 0.32;

const VERTEX = /* glsl */ `
uniform vec2 uSize;
uniform float uCentre;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * vec4(position.x * uSize.x, uCentre + position.y * uSize.y, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uTrace;
uniform vec3 uColor;
uniform vec3 uHot;
uniform float uBeats;
uniform float uBeat;
uniform float uGain;
uniform float uFlat;
uniform vec2 uSize;
uniform vec2 uHead;
varying vec2 vUv;
void main() {
  vec2 ink = texture2D(uTrace, vec2(vUv.x * uBeats, vUv.y)).rg;
  /* Fresh behind the head, fading, and gone just before the head comes round again. */
  float age = fract(fract(uBeat / uBeats) - vUv.x);
  float fresh = mix(0.10, 1.0, pow(1.0 - age, 2.4)) * smoothstep(1.0, 0.90, age);
  float head = exp(-pow(age * uBeats * 5.0, 2.0)) * (1.0 - uFlat);
  float glow = mix(fresh, 1.0, uFlat) + head * 1.4;
  /* The glow of the line starts softly, and the writing point carries a light of its own. */
  float halo = ink.g * mix(0.62, 0.34, uFlat) * mix(smoothstep(0.0, 0.05, age), 1.0, uFlat);
  vec3 col = (mix(uColor, uHot, max(head, uFlat * 0.72)) * ink.r + uColor * halo) * glow;
  float d = length((vUv - uHead) * uSize) / uSize.y;
  float point = (exp(-d * d * 900.0) * 1.2 + exp(-d * d * 60.0) * 0.32) * (1.0 - uFlat);
  col += mix(uColor, uHot, exp(-d * d * 1400.0)) * point;
  gl_FragColor = vec4(col * uGain, 1.0);
  #include <colorspace_fragment>
}
`;

/**
 * One period of the trace, drawn once and repeated across the window. Red holds the line, green its glow.
 * It is drawn again only when its size changes, which happens on resize and while the line goes flat.
 */
class BeatTexture {
  readonly canvas = document.createElement('canvas');
  readonly texture = new CanvasTexture(this.canvas);
  private readonly context = this.canvas.getContext('2d', { alpha: false })!;
  private drawn = '';

  constructor() {
    this.canvas.width = this.canvas.height = 4;
    this.texture.colorSpace = NoColorSpace;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
    this.texture.wrapS = RepeatWrapping;
    this.texture.wrapT = ClampToEdgeWrapping;
  }

  draw(period: number, peak: number, amplitude: number, thickness: number, ratio: number): void {
    const width = Math.max(8, Math.round(period * ratio));
    const height = Math.max(8, Math.round((peak * (1 + DIP) + MARGIN * 2) * ratio));
    const key = `${width}|${height}|${amplitude.toFixed(1)}|${thickness}`;
    if (key === this.drawn) return;
    this.drawn = key;
    const { canvas, context } = this;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      /* A texture keeps its first size on the GPU, so a new size needs a new upload target. */
      this.texture.dispose();
    }
    const base = (MARGIN + peak) * ratio;
    const path = new Path2D();
    const step = Math.max(0.25, 0.4 / ratio);
    for (let x = -period * 0.3; x <= period * 1.3; x += step)
      path.lineTo(x * ratio, base - wave(x / period) * amplitude * ratio);

    context.globalCompositeOperation = 'source-over';
    context.fillStyle = '#000';
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = 'lighter';
    context.lineJoin = context.lineCap = 'round';
    /* Only the shadow lands on the canvas: the stroke itself is drawn far outside of it. */
    const away = width * 4;
    context.save();
    context.translate(-away, 0);
    context.shadowOffsetX = away;
    context.strokeStyle = '#fff';
    for (const [blur, line, strength] of [
      [34, 5, 0.75],
      [11, 2.5, 0.5],
    ] as const) {
      context.shadowBlur = blur * ratio;
      context.shadowColor = `rgb(0 255 0 / ${strength})`;
      context.lineWidth = line * ratio;
      context.stroke(path);
    }
    context.restore();
    context.strokeStyle = '#f00';
    context.lineWidth = thickness * ratio;
    context.stroke(path);
    this.texture.needsUpdate = true;
  }

  /** Frees the memory. The next `draw` starts over, so a scene that mounts twice still works. */
  dispose(): void {
    this.texture.dispose();
    this.canvas.width = this.canvas.height = 4;
    this.drawn = '';
  }
}

function createTrace() {
  const beat = new BeatTexture();
  const uniforms = {
    uTrace: { value: beat.texture },
    uSize: { value: { x: 1, y: 1 } },
    uCentre: { value: 0 },
    uHead: { value: { x: 0, y: 0 } },
    uBeats: { value: 5 },
    uBeat: { value: 0 },
    uGain: { value: 0 },
    uFlat: { value: 0 },
    uColor: { value: linear('#FF2F3C') },
    uHot: { value: new Vector3(1, 0.93, 0.93) },
  };
  const geometry = new PlaneGeometry(1, 1);
  const material = new ShaderMaterial({
    name: 'ecg',
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return {
    beat,
    uniforms,
    mesh,
    dispose: () => {
      geometry.dispose();
      material.dispose();
      beat.dispose();
    },
  };
}

/** The monitor line that runs behind the beating heart and settles into the edge of the dashboard. */
export default function OpdTriageScene() {
  const trace = useMemo(() => createTrace(), []);
  const compiled = useCompiled(trace.mesh);

  useEffect(() => {
    const beat = (time: number): number =>
      heartbeat(time, BPM) * 0.034 * (1 - smoothstep(0.1, 0.2, getProgress('opd-opening')));
    stage.pulse = beat;
    return () => {
      if (stage.pulse === beat) stage.pulse = null;
      trace.dispose();
    };
  }, [trace]);

  useStageFrame(({ time, width, height, unitsPerPixel }) => {
    const line = placeOf('opd-line');
    const { uniforms, mesh, beat } = trace;
    mesh.visible = compiled.current && line !== undefined;
    if (!line || !mesh.visible) return;
    const rect = readRect(line);
    const calm = stageState().motion === 'reduced';
    const flat = smoothstep(0.1, 0.22, getProgress('opd-opening'));
    const arriving = stageState().phase === 'departing' ? 0 : 1 - clamp(stage.travel.value * 1.6);

    const beats = width < 768 ? 3 : 5;
    const peak = Math.min(height * 0.13, 124);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    beat.draw(width / beats, peak, peak * (1 - flat), width < 768 ? 2.4 : 2.8, ratio);

    const above = peak + MARGIN;
    const below = peak * DIP + MARGIN;
    uniforms.uSize.value.x = width * unitsPerPixel;
    uniforms.uSize.value.y = (above + below) * unitsPerPixel;
    uniforms.uCentre.value = (height / 2 - rect.y + (above - below) / 2) * unitsPerPixel;
    uniforms.uBeats.value = beats;
    /* The R peak lands just before the first sound of the heart. */
    const written = (calm ? 3.4 : time * (BPM / 60)) + 0.226;
    uniforms.uBeat.value = written;
    uniforms.uHead.value.x = (written / beats) % 1;
    uniforms.uHead.value.y = (below + wave(written) * peak * (1 - flat)) / (above + below);
    uniforms.uFlat.value = flat;
    uniforms.uGain.value = arriving;
  });

  return <primitive object={trace.mesh} />;
}
