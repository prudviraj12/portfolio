'use client';

import { useSyncExternalStore } from 'react';

export interface Preferences {
  /** `system` follows prefers-reduced-motion. */
  motion: 'system' | 'full' | 'reduced';
  sound: 'off' | 'on';
  scenes: 'on' | 'off';
  analytics: 'on' | 'off';
}

const KEYS: Record<keyof Preferences, string> = {
  motion: 'pr:motion',
  sound: 'pr:sound',
  scenes: 'pr:scenes',
  analytics: 'pr:analytics',
};
const DEFAULTS: Preferences = { motion: 'system', sound: 'off', scenes: 'on', analytics: 'on' };
const ALLOWED: { [K in keyof Preferences]: readonly Preferences[K][] } = {
  motion: ['system', 'full', 'reduced'],
  sound: ['off', 'on'],
  scenes: ['on', 'off'],
  analytics: ['on', 'off'],
};

let snapshot: Preferences | null = null;
const listeners = new Set<() => void>();

function readKey<K extends keyof Preferences>(key: K): Preferences[K] {
  try {
    const raw = window.localStorage.getItem(KEYS[key]) as Preferences[K] | null;
    return raw !== null && ALLOWED[key].includes(raw) ? raw : DEFAULTS[key];
  } catch {
    return DEFAULTS[key];
  }
}

function read(): Preferences {
  snapshot ??= {
    motion: readKey('motion'),
    sound: readKey('sound'),
    scenes: readKey('scenes'),
    analytics: readKey('analytics'),
  };
  return snapshot;
}

export function getPreferences(): Preferences {
  return typeof window === 'undefined' ? DEFAULTS : read();
}

export function setPreference<K extends keyof Preferences>(key: K, value: Preferences[K]): void {
  snapshot = { ...read(), [key]: value };
  try {
    window.localStorage.setItem(KEYS[key], value);
  } catch {
    /* Storage blocked: keep the choice for this page. */
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent): void => {
    if (event.key?.startsWith('pr:')) {
      snapshot = null;
      listener();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribe, read, () => DEFAULTS);
}

export function onPreferences(listener: () => void): () => void {
  return subscribe(listener);
}

export function prefersReducedMotion(preferences = getPreferences()): boolean {
  if (preferences.motion !== 'system') return preferences.motion === 'reduced';
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
