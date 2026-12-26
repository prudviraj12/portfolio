/**
 * The order in which the metal's skin dissolves. The metal and every scene that takes over from it share this,
 * so a particle or a detailed mesh can appear exactly where and when the skin opens.
 */
export const PEEL_GLSL = /* glsl */ `
/* Smooth pseudo noise for smudges and for the peel pattern. */
float weave(vec3 p) {
  float n = sin(p.x * 3.1 + sin(p.y * 2.3 + p.z)) * sin(p.y * 3.7 + sin(p.z * 2.9 - p.x));
  return 0.5 + 0.5 * n * sin(p.z * 3.3 + sin(p.x * 2.1 + p.y * 1.7));
}
/* How far the peel has to go, 0 to 1, before the skin opens at p (in the metal's own space). */
float peelAt(vec3 p) { return (weave(p * 2.4 + 3.0) * 0.72 + (0.5 - 0.5 * p.y) * 0.28) / 1.08; }
`;
