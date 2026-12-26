'use client';

import { useMemo } from 'react';
import { Backdrop } from '@/stage/Backdrop';
import { getProgress, useStageFrame } from '@/stage/hooks';

/**
 * Living tissue in violet light. Far fibres and near fibres pass each other while the page moves, signals run along
 * them, and where the pointer is, it gets brighter. Scrolling to the clusters goes deeper into it.
 */
const FRAGMENT = /* glsl */ `
uniform float uDeep;   /* 0 in front of the sculpture, 1 among the clusters */

/* Thin bright threads where the noise crosses its middle. */
float fibres(vec2 q, float thin, out float along) {
  vec2 bend = vec2(noise(q * 0.7 + 3.1), noise(q * 0.7 + 8.7)) - 0.5;
  q += bend * 1.7;
  float n = noise(q);
  along = noise(q * 0.55 + 21.0);
  return exp(-abs(n - 0.5) * thin);
}

vec3 backdrop(vec2 uv, vec2 p) {
  float a, b;
  vec2 drift = vec2(uTime * 0.010, uTime * 0.006);
  float zoom = 1.0 + uDeep * 0.22;
  float far = fibres(p * 1.7 / zoom + vec2(2.0, -uScroll * 0.55) + drift + uPointer * 0.03, 34.0, a);
  float close = fibres(p * 0.85 / zoom + vec2(7.0, -uScroll * 1.05) - drift + uPointer * 0.08, 46.0, b);
  float haze = clouds(p * 0.75 + vec2(4.0, -uScroll * 0.4) + drift * 2.0);
  float near = pool(p, uPointer, vec2(0.7, 0.7));
  float source = pool(p, vec2(uAspect * 0.42, 0.12), vec2(1.25, 1.1)) * (1.0 - uDeep) + uDeep * 0.30;

  /* Signals travel along the threads. */
  float pulseA = pow(0.5 + 0.5 * sin(a * 34.0 - uTime * 0.9), 14.0);
  float pulseB = pow(0.5 + 0.5 * sin(b * 30.0 + uTime * 0.7), 16.0);

  vec3 colour = mix(vec3(0.026, 0.018, 0.046), vec3(0.092, 0.050, 0.180), smoothstep(0.32, 0.95, haze) * (0.45 + source * 0.9));
  colour += vec3(0.26, 0.17, 0.52) * far * (0.10 + source * 0.17 + near * 0.16);
  colour += vec3(0.44, 0.31, 0.78) * close * (0.10 + source * 0.15 + near * 0.20);
  colour += vec3(0.72, 0.60, 1.0) * (far * far * pulseA * 0.26 + close * close * pulseB * 0.36) * (0.45 + near + source * 0.6);
  float corner = dot(uv - 0.5, uv - 0.5);
  return colour * (1.0 - corner * 0.9);
}
`;

export function Tissue() {
  const uniforms = useMemo(() => ({ uDeep: { value: 0 } }), []);
  useStageFrame(() => {
    uniforms.uDeep.value = getProgress('neural');
  });
  return <Backdrop name="tissue" fragment={FRAGMENT} uniforms={uniforms} />;
}
