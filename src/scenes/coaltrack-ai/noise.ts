import { DataTexture, LinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three';
import { seeded } from '@/lib/math';

const SIDE = 256;

/**
 * Random numbers in a picture. One lookup between four of them replaces four hashes, which is what makes this much rock
 * possible on integrated graphics.
 */
export function createNoise(): DataTexture {
  const random = seeded(1937);
  const data = new Uint8Array(SIDE * SIDE * 4);
  for (let i = 0; i < data.length; i++) data[i] = Math.floor(random() * 256);
  const texture = new DataTexture(data, SIDE, SIDE, RGBAFormat, UnsignedByteType);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Four smooth values between 0 and 1 for the price of one lookup, and the first of them alone. */
export const NOISE = /* glsl */ `
uniform sampler2D uNoise;
vec4 noise4(vec2 p) {
  vec2 i = floor(p), f = p - i;
  return textureLod(uNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / ${SIDE.toFixed(1)}, 0.0);
}
float noise(vec2 p) { return noise4(p).r; }
float sat(float x) { return clamp(x, 0.0, 1.0); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
`;

/** Texts that lie on the picture. The place steps back behind them, softly, and nowhere else. */
export const QUIETS = 3;
export const QUIET = /* glsl */ `
uniform vec4 uQuiet[${QUIETS}];     /* centre and half size, pixels */
uniform float uSaid[${QUIETS}];     /* how much of it is being said, 0 to 1 */
float hush(vec2 px) {
  float light = 1.0;
  for (int i = 0; i < ${QUIETS}; i++) {
    vec2 d = abs(px - uQuiet[i].xy) - uQuiet[i].zw;
    float off = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
    light = min(light, 1.0 - 0.80 * uSaid[i] * smoothstep(130.0, -40.0, off));
  }
  return light;
}
vec3 film(vec3 c) { return (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); }
`;
