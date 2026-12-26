'use client';

import { useMemo } from 'react';
import { Vector4 } from 'three';
import { Backdrop } from '@/stage/Backdrop';
import { getProgress, useStageFrame } from '@/stage/hooks';

const LAMPS = 6;

/**
 * A quiet exhibition hall at night. The wall moves with the page, because the frames hang on it, and every frame has
 * its own lamp above it. In the beginning all light belongs to the trophy.
 */
const FRAGMENT = /* glsl */ `
uniform vec4 uLamps[${LAMPS}];   /* x, upper edge, half the width, strength */
uniform float uTrophy;           /* light on the trophy, 1 to 0 */
uniform float uLift;             /* how far above a frame its lamp hangs */

vec3 backdrop(vec2 uv, vec2 p) {
  vec2 wall = vec2(p.x, p.y - uScroll * 2.0);
  /* Large stone plates with a fine shadow between them. */
  vec2 plate = vec2(1.24, 0.92);
  float row = floor(wall.y / plate.y);
  vec2 cell = vec2(wall.x + (mod(row, 2.0) - 0.5) * plate.x * 0.5, wall.y) / plate;
  vec2 rim = (0.5 - abs(fract(cell) - 0.5)) * plate;
  float joint = 1.0 - smoothstep(0.0, 2.2 * uPixel, min(rim.x, rim.y));
  float bevel = exp(-min(rim.x, rim.y) * 60.0);
  float stone = 0.80 + 0.22 * hash21(floor(cell)) + 0.16 * (noise(wall * vec2(5.0, 8.0)) - 0.5) + 0.12 * (noise(wall * 46.0) - 0.5);

  float light = 0.0, glow = 0.0;
  for (int i = 0; i < ${LAMPS}; i++) {
    vec4 lamp = uLamps[i];
    if (lamp.w < 0.004) continue;
    /* A wall washer: narrow at the lamp, wide below, with a bright scallop where it begins. */
    vec2 d = vec2(p.x - lamp.x, lamp.y + uLift - p.y);
    float wide = lamp.z * (0.34 + 0.78 * smoothstep(0.0, 0.9, d.y));
    float beam = exp(-pow(abs(d.x) / wide, 2.4)) * smoothstep(-0.012, 0.05, d.y) * exp(-max(d.y, 0.0) * 0.85);
    light += beam * lamp.w;
    float bar = length(vec2(max(abs(d.x) - lamp.z * 0.30, 0.0), d.y + 0.012));
    glow += (exp(-bar * 34.0) * 0.75 + (1.0 - smoothstep(1.2 * uPixel, 2.4 * uPixel, bar)) * 0.8) * lamp.w;
  }
  /* One broad cone from above for the trophy, with slow haze in it. */
  vec2 t = vec2(p.x - uAspect * 0.46, 1.25 - p.y);
  float cone = exp(-pow(abs(t.x) / (0.16 + t.y * 0.42), 2.0)) * exp(-t.y * 0.40) * uTrophy;
  cone *= 0.78 + 0.44 * clouds(vec2(p.x * 2.2 + uTime * 0.03, p.y * 1.1 - uTime * 0.05));
  float near = pool(p, uPointer, vec2(0.55, 0.55)) * 0.16;

  vec3 tone = vec3(0.034, 0.030, 0.026) * stone;
  vec3 warm = vec3(0.285, 0.205, 0.112);
  vec3 colour = tone + warm * stone * (light * 0.95 + cone * 0.52 + near);
  colour *= 1.0 - joint * 0.52;
  colour += warm * bevel * (light + cone * 0.7) * 0.18;
  colour += vec3(1.0, 0.82, 0.54) * glow * 0.75;
  float corner = dot(uv - 0.5, uv - 0.5);
  return colour * (1.0 - corner * 0.95);
}
`;

export function Hall() {
  const uniforms = useMemo(
    () => ({
      uLamps: { value: Array.from({ length: LAMPS }, () => new Vector4()) },
      uTrophy: { value: 1 },
      uLift: { value: 0.2 },
    }),
    [],
  );
  useStageFrame(({ width, height }) => {
    uniforms.uTrophy.value = Math.max(0, 1 - getProgress('achievements-opening') * 1.35);
    uniforms.uLift.value = width < 768 ? 76 / height : 0.2;
    let used = 0;
    for (const node of document.querySelectorAll('[data-lamp]')) {
      const box = node.getBoundingClientRect();
      if (box.bottom < -height * 0.4 || box.top > height * 1.3 || used === LAMPS) continue;
      uniforms.uLamps.value[used++]!.set(
        ((box.left + box.width / 2) * 2 - width) / height,
        1 - (2 * box.top) / height,
        box.width / height,
        1,
      );
    }
    for (; used < LAMPS; used++) uniforms.uLamps.value[used]!.w = 0;
  });
  return <Backdrop name="hall" fragment={FRAGMENT} uniforms={uniforms} />;
}
