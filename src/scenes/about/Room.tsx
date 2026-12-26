'use client';

import { useMemo } from 'react';
import { Vector2, Vector4 } from 'three';
import { Backdrop } from '@/stage/Backdrop';
import { useStageFrame } from '@/stage/hooks';
import { partInView } from '@/stage/parts';

const NAMES = ['notes', 'ai', 'football', 'motto'] as const;

/**
 * One room for the whole story. It starts as a photo studio with curtains of brushed silver, becomes the desk the
 * notes lie on, then the field in which signals travel, then a pitch under floodlights. The last words stand in its
 * centre circle.
 */
const FRAGMENT = /* glsl */ `
uniform vec4 uParts;    /* share of the window: notes, ai, football, motto */
uniform float uLine;    /* height of the goal line in the space of p */
uniform vec2 uSpot;     /* height of the centre circle and half its width */

vec3 studio(vec2 p) {
  float sweep = p.x * 1.15 + p.y * 0.22 + clouds(p * vec2(0.5, 0.28) + vec2(uTime * 0.012, uScroll * 0.22)) * 2.6;
  float fold = 0.5 + 0.5 * sin(sweep * 5.2 + uScroll * 0.7);
  float edge = pow(fold, 5.0);
  float body = fold * fold * 0.35;
  /* The key light stands on the upper left like in the reflections of the metal. The second one follows the visitor. */
  float key = pool(p, vec2(-0.75 * uAspect, 1.05), vec2(1.45, 1.35));
  float near = pool(p, uPointer, vec2(0.75, 0.75));
  float low = pool(p, vec2(0.9 * uAspect, -0.9), vec2(1.3, 0.8));
  float light = key * 0.95 + near * 0.3 + low * 0.42;
  vec3 silver = mix(vec3(0.86, 0.90, 1.0), vec3(1.0, 0.965, 0.92), sat(key * 1.4));
  return vec3(0.030) + silver * (body * 0.16 + edge * 0.17) * light + silver * light * 0.018;
}

vec3 desk(vec2 p) {
  /* Ruled paper under a lamp. The lines run with the page. */
  vec2 q = rot2(-0.055) * (p + vec2(0.0, -uScroll * 0.6));
  float lamp = pool(p, vec2(-0.1, 0.42), vec2(1.55, 0.95));
  float ruled = stroke((fract(q.y * 7.5) - 0.5) / 7.5, 1.3);
  float margin = stroke(q.x + uAspect * 0.68, 1.6);
  float grain = noise(vec2(q.x * 3.0, q.y * 160.0)) * 0.5 + noise(q * 90.0) * 0.5;
  vec3 paper = vec3(0.058, 0.050, 0.041) + vec3(0.105, 0.082, 0.055) * lamp;
  paper *= 0.88 + 0.2 * grain;
  paper += vec3(0.13, 0.20, 0.34) * ruled * (0.16 + lamp * 0.42);
  paper += vec3(0.42, 0.10, 0.09) * margin * (0.18 + lamp * 0.4);
  return paper;
}

vec3 thinking(vec2 p) {
  vec2 q = p * 0.85 + vec2(uTime * 0.02, -uScroll * 0.35);
  float a = clouds(q + clouds(q * 1.7 + uTime * 0.03) * 1.1);
  float haze = smoothstep(0.42, 0.95, a);
  float near = pool(p, uPointer, vec2(0.62, 0.62));
  vec3 colour = mix(vec3(0.018, 0.024, 0.046), vec3(0.045, 0.092, 0.20), haze);
  colour += vec3(0.10, 0.07, 0.24) * smoothstep(0.35, 0.9, clouds(q * 1.3 + 9.0)) * 0.42;
  return colour + vec3(0.05, 0.10, 0.20) * near * 0.75;
}

vec3 pitch(vec2 p) {
  float horizon = uLine + 0.36;
  float under = horizon - p.y;
  /* Two masts behind the stands. Their light hangs in the damp air. */
  vec3 sky = mix(vec3(0.020, 0.030, 0.046), vec3(0.030, 0.062, 0.078), smoothstep(0.9, 0.0, p.y - horizon));
  for (int i = 0; i < 2; i++) {
    vec2 mast = vec2(uAspect * (0.16 + float(i) * 0.70), horizon + 1.16);
    vec2 d = p - mast;
    float beam = pow(sat(1.0 - abs(d.x + d.y * (float(i) * 2.0 - 1.0) * -0.55) / (0.10 - d.y * 0.42)), 1.6) * smoothstep(0.02, -0.30, d.y);
    sky += vec3(0.50, 0.62, 0.66) * exp(-dot(d, d) * 26.0) * 0.72;
    sky += vec3(0.11, 0.15, 0.16) * exp(-length(d) * 1.35) * 0.95;
    sky += vec3(0.060, 0.085, 0.090) * beam * exp(d.y * 0.85);
  }
  /* The crowd: a dark tier with a few lights in it. */
  float tier = smoothstep(horizon + 0.19 + noise(vec2(p.x * 9.0, 1.0)) * 0.014, horizon + 0.17, p.y);
  vec2 seat = vec2(p.x * 52.0, (p.y - horizon) * 74.0);
  float phone = step(0.965, hash21(floor(seat))) * smoothstep(0.42, 0.1, length(fract(seat) - 0.5));
  phone *= 0.55 + 0.45 * sin(uTime * 1.3 + hash21(floor(seat) + 3.0) * 40.0);
  sky = mix(sky, vec3(0.012, 0.018, 0.022) + vec3(0.40, 0.46, 0.44) * phone * 0.55, tier);
  /* Grass, mown in stripes that run towards the horizon. */
  float depth = 1.0 / max(under, 0.012);
  float stripe = p.x * min(depth, 24.0) * 0.62;
  float soft = clamp(depth * 0.03, 0.05, 1.0);
  float mown = smoothstep(-soft, soft, cos(stripe * 3.1416)) * smoothstep(30.0, 9.0, depth) + 0.5 * smoothstep(9.0, 30.0, depth);
  float blades = noise(vec2(p.x * depth * 34.0, depth * 46.0)) * smoothstep(7.0, 1.4, depth);
  float lit = exp(-abs(p.x) * 0.34) * 0.6 + 0.4;
  vec3 grass = mix(vec3(0.016, 0.096, 0.046), vec3(0.030, 0.158, 0.072), mown) * lit;
  grass *= 0.80 + 0.46 * blades;
  grass += vec3(0.07, 0.12, 0.09) * exp(-under * 7.0) * 0.7;
  /* The centre circle, and all the light on it. */
  if (uParts.w > 0.001) {
    vec2 c = (p - vec2(0.0, uSpot.x)) / vec2(uSpot.y, 0.62);
    float r = length(c);
    float chalk = 0.72 + 0.28 * blades;
    float line = 1.0 - smoothstep(0.004, 0.012, abs(r - 1.0) * (0.45 + 0.55 * abs(c.x)));
    float half_ = (1.0 - smoothstep(1.0, 3.0, abs(p.y - uSpot.x) / uPixel)) * step(1.0, r);
    grass += vec3(0.022, 0.072, 0.040) * exp(-r * r * 1.4) * uParts.w;
    grass = mix(grass, vec3(0.62, 0.68, 0.64), max(line, half_) * chalk * 0.42 * uParts.w);
  }
  return mix(sky, grass, smoothstep(-0.0025, 0.0025, under));
}

vec3 backdrop(vec2 uv, vec2 p) {
  vec3 colour = studio(p);
  /* Only what is seen is painted. */
  if (uParts.x > 0.001) colour = mix(colour, desk(p), uParts.x);
  if (uParts.y > 0.001) colour = mix(colour, thinking(p), uParts.y);
  if (uParts.z > 0.001) colour = mix(colour, pitch(p), uParts.z);
  float corner = dot(uv - 0.5, uv - 0.5);
  return colour * (1.0 - corner * 0.75);
}
`;

export function Room() {
  const uniforms = useMemo(
    () => ({
      uParts: { value: new Vector4() },
      uLine: { value: -0.7 },
      uSpot: { value: new Vector2(0, 1) },
    }),
    [],
  );
  useStageFrame(({ width, height }) => {
    const [notes, ai, football, motto] = NAMES.map((name) => partInView(name, height));
    uniforms.uParts.value.set(notes!, ai!, Math.max(football!, motto!), motto!);
    const line = document.querySelector('[data-goal-line]')?.getBoundingClientRect();
    if (line) uniforms.uLine.value = 1 - (2 * line.bottom) / height;
    const spot = document.querySelector('[data-part="motto"]')?.getBoundingClientRect();
    if (spot)
      uniforms.uSpot.value.set(1 - (spot.top + spot.bottom) / height, Math.min((width / height) * 0.9, 1.22));
  });
  return <Backdrop name="about" fragment={FRAGMENT} uniforms={uniforms} />;
}
