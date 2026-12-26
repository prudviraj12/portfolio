'use client';

import { setPreference, usePreferences } from '@/lib/preferences';

/** Sound is silent until the visitor turns it on. The engine is only downloaded after that. */
export function useSound(): { on: boolean; toggle: () => void } {
  const preferences = usePreferences();
  const on = preferences.sound === 'on';
  return { on, toggle: () => setPreference('sound', on ? 'off' : 'on') };
}
