'use client';

import { useMemo } from 'react';
import { Vector3 } from 'three';
import { damp } from '@/lib/math';
import { Backdrop } from '@/stage/Backdrop';
import { getProgress, placeOf, readRect, useStageFrame } from '@/stage/hooks';
import { stageState } from '@/stage/store';

/**
 * An evening at the desk. The page begins in front of the window, leans over the desk while the city is built on it,
 * passes the glow of the code, and ends at the front edge of the desk, where a screen and one warm lamp are on.
 */
const FRAGMENT = /* glsl */ `
uniform float uDesk;   /* far edge of the desk below the window */
uniform float uFront;  /* the same edge at the end of the page, behind the keyboard */
uniform float uWords;  /* how much of the code is lit */
uniform vec3 uCity;    /* middle of the city and how much of it stands */

const vec3 CYAN = vec3(0.216, 0.843, 0.933);
const vec3 WARM = vec3(1.0, 0.70, 0.36);

/* What is outside: q.y counts from the desk upwards. */
vec3 dusk(vec2 q) {
  float t = sat(q.y / 1.55);
  vec3 sky = mix(vec3(0.50, 0.335, 0.245), vec3(0.135, 0.270, 0.345), smoothstep(0.02, 0.46, t));
  sky = mix(sky, vec3(0.030, 0.082, 0.135), smoothstep(0.36, 1.0, t));
  sky += vec3(0.05, 0.03, 0.02) * (clouds(vec2(q.x * 1.3, q.y * 4.6) + 3.0) - 0.5) * smoothstep(1.0, 0.1, t);
  /* Roofs far away, and the lamps in front of them, out of focus. */
  float house = floor(q.x * 3.6);
  float along = fract(q.x * 3.6);
  float roof = mix(hash21(vec2(house, 4.0)), hash21(vec2(house + 1.0, 4.0)), smoothstep(0.90, 1.0, along)) * 0.30 + 0.20;
  sky = mix(sky, vec3(0.040, 0.080, 0.106), smoothstep(0.018, -0.018, q.y - roof) * 0.90);
  vec2 c = q * vec2(6.4, 7.4) + vec2(0.0, 0.35);
  vec2 id = floor(c);
  float seed = hash21(id + 17.0);
  vec2 off = (hash22(id) - 0.5) * 0.42 + 0.5;
  float r = 0.13 + 0.17 * hash21(id + 5.0);
  float disc = smoothstep(r, r - 0.07, length((fract(c) - off) * vec2(1.0, 6.4 / 7.4)));
  float lit = step(0.52, seed) * smoothstep(0.62, 0.30, q.y);
  sky += mix(WARM, CYAN, step(0.80, seed)) * disc * lit * (0.10 + 0.26 * hash21(id + 9.0));
  return sky;
}

/* The window with its blind. The slats follow the pointer a little, as if somebody touched the cord. */
vec3 window(vec2 q, float soft) {
  vec3 view = dusk(q);
  float s = q.y / 0.082;
  float f = fract(s);
  float shut = 0.40 + 0.10 * uPointer.y + 0.24 * smoothstep(0.7, 1.7, q.y);
  float slat = smoothstep(0.0, 0.10 + soft, f) * smoothstep(shut + 0.12 + soft, shut, f);
  vec3 metal = vec3(0.026, 0.046, 0.058) + view * 0.20 * smoothstep(shut * 0.4, shut, f);
  vec3 color = mix(view * 1.05, metal, slat);
  float cord = smoothstep(0.010 + soft * 0.02, 0.004, abs(abs(q.x) - 0.66));
  color = mix(color, vec3(0.022, 0.038, 0.046), cord * 0.85);
  return color;
}

/* Lines of code on a screen that is out of focus. */
vec3 code(vec2 q) {
  float line = q.y / 0.092;
  float row = floor(line);
  float up = abs(fract(line) - 0.5) * 2.0;
  float dent = floor(hash21(vec2(row, 2.0)) * 4.0);
  float reach = dent + 2.0 + floor(hash21(vec2(row, 3.0)) * 7.0);
  float x = (q.x + 1.7) / 0.175;
  float cell = floor(x);
  float seed = hash21(vec2(cell, row));
  float wide = 0.40 + 0.44 * hash21(vec2(cell, row + 40.0));
  float word = smoothstep(0.0, 0.16, fract(x)) * smoothstep(wide + 0.12, wide - 0.06, fract(x));
  word *= smoothstep(0.62, 0.14, up) * step(dent, cell) * step(cell, reach) * step(0.12, hash21(vec2(row, 8.0)));
  vec3 tone = seed < 0.18 ? WARM : seed < 0.62 ? CYAN : vec3(0.62, 0.78, 0.82);
  return tone * word * (0.45 + 0.55 * seed);
}

vec3 backdrop(vec2 uv, vec2 p) {
  vec2 lean = uPointer * 0.02;
  vec3 color = vec3(0.027, 0.043, 0.052);

  if (p.y > uDesk - 0.01) {
    vec2 q = vec2(p.x + lean.x, p.y - uDesk + lean.y);
    float half_ = min(1.36, uAspect * 0.94);
    float side = smoothstep(half_ + 0.012, half_ - 0.012, abs(q.x));
    float sill = smoothstep(0.050, 0.062, q.y);
    vec3 wall = vec3(0.030, 0.049, 0.060) * (0.75 + 0.5 * noise(q * 3.0));
    /* The evening comes in around the frame. */
    wall += vec3(0.050, 0.060, 0.062) * exp(-max(abs(q.x) - half_, 0.0) * 4.6);
    color = mix(wall, window(q, 0.05), side * sill);
    color *= mix(1.0, 0.50, smoothstep(0.55 * uAspect, 1.05 * uAspect, abs(p.x)));
  }

  float desk = smoothstep(uDesk + 0.003, uDesk - 0.003, p.y);
  if (desk > 0.0) {
    float down = max(uDesk - p.y, 0.0);
    float near = smoothstep(0.35, 1.9, down);
    float streak = noise(vec2(p.x * 2.2, (p.y - uScroll * 2.0) * 60.0)) * 0.6 + noise(vec2(p.x * 9.0, (p.y - uScroll * 2.0) * 190.0)) * 0.4;
    vec3 top = vec3(0.030, 0.046, 0.053) * (0.70 + 0.55 * streak) * mix(1.15, 0.78, near);
    /* The window lies in the polish of the desk. */
    vec2 mirror = vec2(p.x * (1.0 + down * 0.10) + (streak - 0.5) * 0.018, 0.06 + down * 1.35);
    if (down < 1.2) top += window(mirror, 0.34) * 0.44 * exp(-down * 2.5) * smoothstep(1.2, 0.8, down) * smoothstep(uAspect * 1.02, uAspect * 0.45, abs(p.x));
    top += CYAN * vec3(0.10, 0.105, 0.11) * uCity.z * pool(p, uCity.xy - vec2(0.0, 0.08), vec2(1.15, 0.46));
    color = mix(color, top, desk);
  }

  if (uWords > 0.004) {
    vec2 q = vec2(p.x - lean.x * 2.0, p.y - uScroll * 1.25);
    float here = smoothstep(-0.25 * uAspect, 0.85 * uAspect, p.x) * 0.75 + 0.25;
    here *= smoothstep(0.0, 0.18, uv.y) * smoothstep(1.0, 0.72, uv.y);
    color += code(rot2(-0.05) * q) * uWords * here * 0.21;
    color += vec3(0.010, 0.036, 0.043) * uWords * pool(p, vec2(uAspect * 0.62, -0.1), vec2(1.0, 0.9));
  }

  if (uFront > -1.2) {
    /* The lamp stands to the right, outside of the picture. */
    float on = smoothstep(-1.2, -0.75, uFront);
    vec2 lamp = vec2(uAspect * 0.96, uFront + 0.42);
    vec2 l = (p - lamp) * vec2(0.62, 0.95);
    float warm = exp(-length(l) * 1.75) * on;
    color += WARM * warm * vec3(0.42, 0.355, 0.29) * smoothstep(uFront - 0.004, uFront + 0.004, p.y);
    float front = smoothstep(uFront + 0.004, uFront - 0.004, p.y);
    if (front > 0.0) {
      float down = max(uFront - p.y, 0.0);
      float away = 1.0 / (down * 1.3 + 0.24);
      vec2 at = vec2(p.x * away * 0.7, away * 1.4);
      float grain = 0.55 * noise(vec2(at.x * 1.5, at.y * 26.0)) + 0.45 * noise(vec2(at.x * 6.0, at.y * 110.0));
      vec3 wood = mix(vec3(0.066, 0.048, 0.038), vec3(0.150, 0.104, 0.072), grain);
      float shine = pool(p, vec2(uAspect * 0.74, uFront - 0.24), vec2(1.05, 0.52));
      vec3 top = wood * (0.46 + 1.9 * shine * on);
      top += CYAN * 0.105 * exp(-down * 5.0) * smoothstep(0.95, 0.2, abs(p.x - uAspect * 0.18) / uAspect);
      color = mix(color, top, front);
    }
  }
  vec2 corner = uv - 0.5;
  return color * (1.0 - 0.72 * dot(corner, corner));
}
`;

/** Far away, where nothing of it is in the window. */
const AWAY = -4;

export function Evening() {
  const uniforms = useMemo(
    () => ({
      uDesk: { value: -0.5 },
      uFront: { value: AWAY },
      uWords: { value: 0 },
      uCity: { value: new Vector3() },
    }),
    [],
  );
  useStageFrame(({ dt, width, height }) => {
    const upright = height / 2;
    const scrolled = window.scrollY / height;
    const calm = stageState().motion === 'reduced';
    /* The window is further away than the page, so it leaves a little more slowly. */
    uniforms.uDesk.value = (width < 768 ? -0.36 : -0.44) + scrolled * 1.78;

    const board = placeOf('keyboard');
    const rect = board ? readRect(board) : null;
    uniforms.uFront.value = rect && rect.height > 0 ? 1 - (rect.y - rect.height * 0.46) / upright : AWAY;

    const passed = getProgress('coding-words');
    const lit = passed <= 0 || passed >= 1 ? 0 : Math.min(1, passed * 4, (1 - passed) * 3.2);
    uniforms.uWords.value = calm ? lit : damp(uniforms.uWords.value, lit, 5, dt);

    const town = placeOf('city');
    const place = town ? readRect(town) : null;
    const built = calm ? 1 : getProgress('coding-city');
    if (place) uniforms.uCity.value.set((place.x - width / 2) / upright, 1 - place.y / upright, built);
    else uniforms.uCity.value.z = 0;
  });
  return <Backdrop name="evening" fragment={FRAGMENT} uniforms={uniforms} />;
}
