import type { ComponentType } from 'react';
import type { RouteKey } from './themes';

type SceneLoader = () => Promise<{ default: ComponentType }>;

/**
 * Detailed scenes that sit around the metal on each route. Loaded only for the active route.
 * Home needs nothing beyond the metal itself.
 */
export const SCENES: Partial<Record<RouteKey, SceneLoader>> = {
  projects: () => import('@/scenes/projects'),
};

const loaded = new Map<RouteKey, ReturnType<SceneLoader>>();

export function loadScene(key: RouteKey): ReturnType<SceneLoader> | null {
  const loader = SCENES[key];
  if (!loader) return null;
  let running = loaded.get(key);
  if (!running) {
    running = loader();
    running.catch(() => loaded.delete(key));
    loaded.set(key, running);
  }
  return running;
}
