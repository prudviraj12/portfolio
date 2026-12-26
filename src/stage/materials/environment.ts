'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import {
  BackSide,
  Mesh,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { STUDIO_FUNCTION, STUDIO_UNIFORMS } from '../metal/glsl/studio';
import { linear, studioUniforms } from '../metal/studioUniforms';
import { stageLoop } from '../runtime/loop';
import { STAGE_THEMES, type RouteKey } from '../themes';

/** Photograph the studio into a prefiltered map, so that standard and glass materials share its light. */
export function buildStudioEnvironment(
  renderer: WebGLRenderer,
  key: RouteKey,
): { texture: Texture; dispose: () => void } {
  const theme = STAGE_THEMES[key];
  const scene = new Scene();
  const material = new ShaderMaterial({
    side: BackSide,
    vertexShader:
      'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vDir;
float sat(float x) { return clamp(x, 0.0, 1.0); }
${STUDIO_UNIFORMS}
${STUDIO_FUNCTION}
void main() { gl_FragColor = vec4(studio(normalize(vDir), 0.02), 1.0); }`,
    uniforms: {
      uKey: { value: linear(theme.light) },
      uFill: { value: linear(theme.fill) },
      uRoom: { value: linear(theme.room ?? '#000000') },
      uKeyGain: { value: theme.gain },
      uLightShift: { value: studioUniforms.uLightShift.value.clone().set(0, 0) },
      uLamp: { value: studioUniforms.uLamp.value.clone().setW(0) },
    },
  });
  const geometry = new SphereGeometry(5, 48, 32);
  scene.add(new Mesh(geometry, material));
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(scene, 0, 0.1, 20);
  generator.dispose();
  geometry.dispose();
  material.dispose();
  return { texture: target.texture, dispose: () => target.dispose() };
}

/** The studio as an environment map for the given section. Null for the first frame. */
export function useStudioEnvironment(key: RouteKey): Texture | null {
  const gl = useThree((state) => state.gl);
  const [texture, setTexture] = useState<Texture | null>(null);
  useEffect(() => {
    const environment = buildStudioEnvironment(gl, key);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the renderer only exists after mount
    setTexture(environment.texture);
    stageLoop.poke();
    return () => environment.dispose();
  }, [gl, key]);
  return texture;
}
