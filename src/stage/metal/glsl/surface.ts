import { VOLUME_EXTENT } from './sdf';

/**
 * For vertex shaders. Finds a point on the surface of any form, so particles can start exactly where the
 * metal ends. `seed` is random in 0..1. Works on the volume from `useForm(shape)`, in the metal's own space:
 * multiply the result with the metal's world matrix to stand on the piece that is on screen.
 */
export const SURFACE_GLSL = /* glsl */ `
float formDistance(highp sampler3D form, vec3 p) {
  return textureLod(form, p / ${(VOLUME_EXTENT * 2).toFixed(4)} + 0.5, 0.0).r;
}
vec3 formNormal(highp sampler3D form, vec3 p) {
  const vec2 e = vec2(0.03, -0.03);
  return normalize(
    e.xyy * formDistance(form, p + e.xyy) + e.yyx * formDistance(form, p + e.yyx) +
    e.yxy * formDistance(form, p + e.yxy) + e.xxx * formDistance(form, p + e.xxx) + 1e-6);
}
/* Walks from a random place in the volume to the nearest surface. Six steps are enough for every form. */
vec3 onSurface(highp sampler3D form, vec3 seed, out vec3 normal) {
  vec3 p = (seed - 0.5) * 2.1;
  for (int i = 0; i < 6; i++) {
    normal = formNormal(form, p);
    p -= normal * formDistance(form, p);
    p = clamp(p, -1.2, 1.2);
  }
  return p;
}
`;
