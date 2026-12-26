import { Color, Vector2, Vector3, Vector4 } from 'three';

/**
 * Uniform objects shared by reference between every material that samples the studio.
 * Updating them once per frame relights the metal, the chrome meshes and the floor together.
 */
export const studioUniforms = {
  uKey: { value: new Vector3(0.4, 0.57, 0.95) },
  uFill: { value: new Vector3(0.5, 0.5, 0.5) },
  uRoom: { value: new Vector3(0, 0, 0) },
  uKeyGain: { value: 1 },
  uLightShift: { value: new Vector2(0, 0) },
  uLamp: { value: new Vector4(0, 0, 1, 0) },
};

const scratch = new Color();

/** Hex colour to a linear RGB vector. */
export function linear(hex: string, target = new Vector3()): Vector3 {
  scratch.set(hex);
  return target.set(scratch.r, scratch.g, scratch.b);
}
