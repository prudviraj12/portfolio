import type { StaticReason } from '../store';

export interface Support {
  webgl: boolean;
  reason: StaticReason | null;
}

const PREFERENCE_KEY = 'pr:scenes';

export function scenesPreference(): 'on' | 'off' {
  try {
    return window.localStorage.getItem(PREFERENCE_KEY) === 'off' ? 'off' : 'on';
  } catch {
    return 'on';
  }
}

export function setScenesPreference(value: 'on' | 'off'): void {
  try {
    window.localStorage.setItem(PREFERENCE_KEY, value);
  } catch {
    /* Private mode: the choice lasts for this page only. */
  }
}

/** Decide whether live scenes are worth starting. A software renderer counts as unavailable. */
export function detectSupport(): Support {
  const params = new URLSearchParams(window.location.search);
  if (params.get('stage') === 'static' || scenesPreference() === 'off')
    return { webgl: false, reason: 'preference' };

  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  if (connection?.saveData || memory <= 1) return { webgl: false, reason: 'low-power' };

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!gl) return { webgl: false, reason: 'no-webgl' };
    const renderable =
      gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (!renderable) return { webgl: false, reason: 'no-webgl' };
    return { webgl: true, reason: null };
  } catch {
    return { webgl: false, reason: 'no-webgl' };
  }
}
