'use client';

import { useEffect, useMemo } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Mesh, ShaderMaterial, Vector3 } from 'three';
import { clamp, smoothstep } from '@/lib/math';
import { getAnchor, readRect } from '@/stage/runtime/anchors';
import { getProgress, stage, useCompiled, useStageFrame } from '@/stage/hooks';
import { heartbeat } from '@/stage/metal/MetalDirector';
import { linear } from '@/stage/metal/studioUniforms';
import { stageState } from '@/stage/store';

const BPM = 62;
const POINTS = 1500;

const VERTEX = /* glsl */ `
attribute float along;
attribute float side;
uniform float uWidth;
uniform float uAmplitude;
uniform float uBeats;
uniform float uBeat;
uniform float uHalf;
uniform float uCentre;
uniform float uFlat;
varying float vSide;
varying float vAge;
varying float vAlong;

float bump(float p, float centre, float width) { float d = (p - centre) / width; return exp(-d * d); }

/* One heartbeat as a monitor draws it: P, QRS and T. */
float wave(float p) {
  p = fract(p);
  return 0.105 * bump(p, 0.150, 0.030) - 0.130 * bump(p, 0.262, 0.0090) + bump(p, 0.286, 0.0115)
       - 0.300 * bump(p, 0.312, 0.0115) + 0.235 * bump(p, 0.530, 0.046);
}

vec2 trace(float a) {
  /* The R peak lands just before the first sound of the heart. */
  float y = wave(a * uBeats + 0.226) * uAmplitude * (1.0 - uFlat);
  return vec2((a - 0.5) * uWidth, uCentre + y);
}

void main() {
  float d = 0.35 / float(${POINTS});
  vec2 p = trace(along);
  vec2 t = normalize(trace(along + d) - trace(along - d));
  vec2 n = vec2(-t.y, t.x);
  float head = fract(uBeat / uBeats);
  vAge = fract(head - along);
  vSide = side;
  vAlong = along;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + n * side * uHalf, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uHot;
uniform float uSoft;
uniform float uGain;
uniform float uFlat;
uniform float uBeats;
varying float vSide;
varying float vAge;
varying float vAlong;
void main() {
  float across = uSoft > 0.5 ? pow(1.0 - abs(vSide), 2.6) * 0.34 : 1.0 - smoothstep(0.55, 1.0, abs(vSide));
  /* Fresh behind the head, fading, and gone just before the head comes round again. */
  float fresh = mix(0.10, 1.0, pow(1.0 - vAge, 2.4)) * smoothstep(1.0, 0.90, vAge);
  float glow = mix(fresh, 1.0, uFlat);
  float head = exp(-pow(vAge * uBeats * 5.0, 2.0)) * (1.0 - uFlat);
  vec3 col = mix(uColor, uHot, max(head, uFlat * 0.72)) * (glow + head * 1.6);
  gl_FragColor = vec4(col * across * uGain, 1.0);
  #include <colorspace_fragment>
}
`;

function createTrace(): { group: Group; line: ShaderMaterial; halo: ShaderMaterial; dispose: () => void } {
  const along = new Float32Array(POINTS * 2);
  const side = new Float32Array(POINTS * 2);
  const index = new Uint16Array((POINTS - 1) * 6);
  for (let i = 0; i < POINTS; i++) {
    along[i * 2] = along[i * 2 + 1] = i / (POINTS - 1);
    side[i * 2] = -1;
    side[i * 2 + 1] = 1;
    if (i < POINTS - 1) index.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], i * 6);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(POINTS * 6), 3));
  geometry.setAttribute('along', new BufferAttribute(along, 1));
  geometry.setAttribute('side', new BufferAttribute(side, 1));
  geometry.setIndex(new BufferAttribute(index, 1));
  const group = new Group();
  const make = (soft: boolean): ShaderMaterial => {
    const material = new ShaderMaterial({
      name: 'ecg',
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uWidth: { value: 1 },
        uAmplitude: { value: 0 },
        uBeats: { value: 5 },
        uBeat: { value: 0 },
        uHalf: { value: 0.01 },
        uCentre: { value: 0 },
        uFlat: { value: 0 },
        uColor: { value: linear('#FF2F3C') },
        uHot: { value: new Vector3(1, 0.93, 0.93) },
        uSoft: { value: soft ? 1 : 0 },
        uGain: { value: 0 },
      },
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    group.add(mesh);
    return material;
  };
  const halo = make(true);
  const line = make(false);
  return {
    group,
    line,
    halo,
    dispose: () => {
      geometry.dispose();
      line.dispose();
      halo.dispose();
    },
  };
}

/** The monitor line that runs behind the beating heart and settles into the edge of the dashboard. */
export default function OpdTriageScene() {
  const trace = useMemo(() => createTrace(), []);
  const compiled = useCompiled(trace.group);

  useEffect(() => {
    const beat = (time: number): number => heartbeat(time, BPM) * 0.034 * (1 - smoothstep(0.1, 0.2, getProgress('opd-opening')));
    const { director } = stage;
    if (director) director.pulse = beat;
    return () => {
      if (stage.director && stage.director.pulse === beat) stage.director.pulse = null;
      trace.dispose();
    };
  }, [trace]);

  useStageFrame(({ time, width, height, unitsPerPixel }) => {
    const anchor = getAnchor('opd-line');
    trace.group.visible = compiled.current && anchor !== undefined;
    if (!anchor || !trace.group.visible) return;
    const rect = readRect(anchor.element);
    const progress = getProgress('opd-opening');
    const calm = stageState().motion === 'reduced';
    const flat = smoothstep(0.1, 0.22, progress);
    const arriving = stageState().phase === 'departing' ? 0 : 1 - clamp(stage.travel.value * 1.6);
    const beat = calm ? 3.4 : time * (BPM / 60);
    for (const material of [trace.line, trace.halo]) {
      const u = material.uniforms;
      u.uWidth!.value = (width + 40) * unitsPerPixel;
      u.uBeats!.value = width < 768 ? 3 : 5;
      u.uAmplitude!.value = Math.min(height * 0.13, 124) * unitsPerPixel;
      u.uCentre!.value = -(rect.y - height / 2) * unitsPerPixel;
      u.uBeat!.value = beat;
      u.uFlat!.value = flat;
      u.uGain!.value = arriving;
    }
    trace.line.uniforms.uHalf!.value = (width < 768 ? 1.35 : 1.7) * unitsPerPixel;
    trace.halo.uniforms.uHalf!.value = 24 * unitsPerPixel;
  });

  return <primitive object={trace.group} />;
}
