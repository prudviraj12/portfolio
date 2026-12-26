import type { ComponentType } from 'react';
import type { RouteKey } from './themes';

type SceneLoader = () => Promise<{ default: ComponentType }>;

/**
 * Detailed scenes that sit around the metal on each route. Loaded only for the active route.
 * Home needs nothing beyond the metal itself.
 */
export const SCENES: Partial<Record<RouteKey, SceneLoader>> = {
  about: () => import('@/scenes/about'),
  projects: () => import('@/scenes/projects'),
  skills: () => import('@/scenes/skills'),
  achievements: () => import('@/scenes/achievements'),
  education: () => import('@/scenes/education'),
  coding: () => import('@/scenes/coding'),
  contact: () => import('@/scenes/contact'),
  'opd-triage': () => import('@/scenes/opd-triage'),
  'gallery-organizer': () => import('@/scenes/gallery-organizer'),
  'freelens-ai': () => import('@/scenes/freelens-ai'),
  ledgerly: () => import('@/scenes/ledgerly'),
  'coaltrack-ai': () => import('@/scenes/coaltrack-ai'),
  'digital-xerox': () => import('@/scenes/digital-xerox'),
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
