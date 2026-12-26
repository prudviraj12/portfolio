'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';
import { smoothstep } from '@/lib/math';
import { getProgress, useCompiled, useStageFrame } from '@/stage/hooks';
import { linear } from '@/stage/metal/studioUniforms';
import { stageState } from '@/stage/store';

const DOTS = /* glsl */ `
uniform vec2 uSize;
uniform vec3 uInk;
uniform float uAmount;
uniform float uCell;
uniform float uShift;
void main() {
  vec2 p = gl_FragCoord.xy / uSize;
  p.y = 1.0 - p.y;
  vec2 q = gl_FragCoord.xy / uCell;
  float c = cos(0.35), s = sin(0.35);
  q = mat2(c, s, -s, c) * q;
  vec2 cell = floor(q);
  /* One tone per dot, taken at its centre, like a real screen. */
  vec2 middle = transpose(mat2(c, s, -s, c)) * (cell + 0.5) * uCell / uSize;
  middle.y = 1.0 - middle.y;
  float tone = clamp(middle.x * 0.62 + middle.y * 0.75 - 0.42 - uShift, 0.0, 1.0);
  float d = length(q - cell - 0.5);
  float r = sqrt(tone) * 0.6;
  float a = smoothstep(r + 0.03, r - 0.03, d) * step(0.02, r);
  gl_FragColor = vec4(uInk, a * uAmount);
  #include <colorspace_fragment>
}
`;

/** A field of ink dots behind the metal, printed on the cobalt. It thins out when the poster makes way. */
export default function XeroxScene() {
  const field = useMemo(() => {
    const mesh = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        name: 'halftone-field',
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.999, 1.0); }',
        fragmentShader: DOTS,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          uSize: { value: new Vector2(1, 1) },
          uInk: { value: linear('#142a9c') },
          uAmount: { value: 0 },
          uCell: { value: 25 },
          uShift: { value: 0 },
        },
      }),
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = -10;
    return mesh;
  }, []);
  const canvas = useThree((state) => state.gl.domElement);
  const compiled = useCompiled(field);
  useEffect(
    () => () => {
      field.geometry.dispose();
      field.material.dispose();
    },
    [field],
  );

  useStageFrame(({ dt, width, height }) => {
    const u = field.material.uniforms;
    const { phase, preview, motion } = stageState();
    const wanted = compiled.current && phase !== 'departing' && !preview ? 1 : 0;
    u.uAmount!.value +=
      (wanted - (u.uAmount!.value as number)) * (motion === 'reduced' ? 1 : 1 - Math.exp(-7 * dt));
    field.visible = u.uAmount!.value > 0.004;
    if (!field.visible) return;
    const ratio = canvas.width / Math.max(width, 1);
    (u.uSize!.value as Vector2).set(canvas.width, canvas.height);
    u.uCell!.value = (Math.max(width / 1600, height / 1000) * 25 * ratio) as number;
    u.uShift!.value = motion === 'reduced' ? 0 : smoothstep(0.06, 0.3, getProgress('xerox-opening')) * 0.55;
  });
  return <primitive object={field} />;
}
