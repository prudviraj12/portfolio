'use client';

import { useMemo } from 'react';
import { Vector4 } from 'three';
import { useEarth } from '@/features/contact/earth';
import { Backdrop } from '@/stage/Backdrop';
import { damp } from '@/lib/math';
import { placeOf, readRect, useStageFrame } from '@/stage/hooks';

/**
 * The night a letter needs to get here. Stars above the envelope, a thin atmosphere around the globe, and the first
 * light behind the hills when the page ends.
 */
const FRAGMENT = /* glsl */ `
uniform vec4 uGlobe;    /* centre, radius, and how much of it is there */
uniform float uDawn;    /* 0 night, 1 first light */

float stars(vec2 q, float share, float size) {
  vec2 cell = floor(q);
  vec2 spot = hash22(cell) * 0.7 + 0.15;
  float seed = hash21(cell + 17.0);
  float on = step(1.0 - share, seed);
  float d = length(fract(q) - spot);
  float twinkle = 0.62 + 0.38 * sin(uTime * (0.5 + seed * 1.4) + seed * 90.0);
  return on * smoothstep(size, 0.0, d) * twinkle * (0.35 + 0.65 * hash21(cell + 5.0));
}

float ridge(float x, float seed) {
  return noise(vec2(x * 1.3 + seed, seed)) * 0.62 + noise(vec2(x * 4.1 + seed, seed * 2.0)) * 0.22 + noise(vec2(x * 11.0, seed)) * 0.05;
}

vec3 backdrop(vec2 uv, vec2 p) {
  float rise = uScroll * 0.10;
  vec2 q = rot2(0.06 + uPage * 0.05) * p;
  float unit = 1.0 / uPixel;
  /* The night: blue above, and always a trace of the sun that has gone down behind the horizon. */
  float low = sat(0.5 - p.y * 0.5);
  vec3 colour = mix(vec3(0.016, 0.022, 0.042), vec3(0.044, 0.040, 0.054), low);
  colour += vec3(0.30, 0.135, 0.035) * exp(-(p.y + 1.02) * 2.7) * (0.36 + 0.10 * noise(vec2(p.x * 1.2, 2.0)));
  /* A band of far stars. */
  float band = exp(-pow((q.x * 0.55 + q.y - 0.42) / 0.55, 2.0));
  float dust = clouds(q * 1.5 + vec2(rise, 3.0));
  colour += vec3(0.070, 0.078, 0.125) * band * smoothstep(0.30, 0.85, dust) * (1.0 - uDawn * 0.7);
  float night = (1.0 - uDawn * 0.85) * smoothstep(-1.0, -0.2, p.y);
  float s = stars((q + vec2(0.0, -rise)) * unit / 62.0, 0.34 + band * 0.28, 0.022) * 0.85;
  s += stars((q + vec2(3.7, -rise * 1.8)) * unit / 150.0, 0.30, 0.0145) * 1.25;
  colour += vec3(0.86, 0.90, 1.0) * s * night;

  /* Air around the globe, brighter on the side of the sun. */
  if (uGlobe.w > 0.001) {
    vec2 d = p - uGlobe.xy;
    float away = length(d) / uGlobe.z;
    float side = sat(dot(normalize(d + 1e-4), normalize(vec2(0.8, -0.35))) * 0.5 + 0.5);
    float air = exp(-max(away - 1.0, 0.0) * 5.5) * smoothstep(0.90, 1.0, away);
    colour += mix(vec3(0.10, 0.17, 0.32), vec3(0.62, 0.32, 0.10), side * side) * air * 0.62 * uGlobe.w;
    colour += vec3(0.05, 0.07, 0.13) * exp(-max(away - 1.0, 0.0) * 1.6) * uGlobe.w * 0.6;
  }
  /* The morning comes up behind the hills. */
  if (uDawn > 0.001) {
    float line = -0.80 + (uDawn - 1.0) * 0.55;
    float up = p.y - line;
    vec3 morning = vec3(0.60, 0.27, 0.075) * exp(-max(up, 0.0) * 3.0) + vec3(0.17, 0.085, 0.10) * exp(-max(up, 0.0) * 1.15);
    colour += morning * uDawn * (0.50 + 0.22 * pool(p, vec2(uAspect * 0.42, line), vec2(0.8, 0.5)));
    float hillFar = line - 0.10 + ridge(p.x * 0.8 + uPointer.x * 0.01, 4.0) * 0.30;
    float hillNear = line - 0.24 + ridge(p.x * 1.1 + uPointer.x * 0.03, 9.0) * 0.27;
    colour = mix(colour, vec3(0.085, 0.045, 0.040) * uDawn + colour * 0.12, smoothstep(uPixel, -uPixel, p.y - hillFar));
    colour = mix(colour, vec3(0.020, 0.014, 0.018), smoothstep(uPixel, -uPixel, p.y - hillNear));
  }
  float corner = dot(uv - 0.5, uv - 0.5);
  return colour * (1.0 - corner * 0.45);
}
`;

export function Sky() {
  const uniforms = useMemo(() => ({ uGlobe: { value: new Vector4(0, 0, 1, 0) }, uDawn: { value: 0 } }), []);
  useStageFrame(({ width, height, dt }) => {
    const marker = placeOf('contact');
    const globe = uniforms.uGlobe.value;
    if (marker) {
      const box = readRect(marker);
      const size = Math.min(box.width, box.height) * 0.43;
      globe.set((box.x * 2 - width) / height, 1 - (2 * box.y) / height, (2 * size) / height, globe.w);
    }
    globe.w = damp(globe.w, marker && useEarth.getState().open ? 1 : 0, 5, dt);
    const footer = document.querySelector('[data-part="morning"]')?.getBoundingClientRect();
    uniforms.uDawn.value = footer
      ? Math.min(1, Math.max(0, (height - footer.top) / Math.min(footer.height, height)))
      : 0;
  });
  return <Backdrop name="sky" fragment={FRAGMENT} uniforms={uniforms} />;
}
