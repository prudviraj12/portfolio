import { create } from 'zustand';
import type { ProjectKey, RouteKey } from '@/stage/themes';
import { PROJECT_KEYS } from '@/stage/themes';

/**
 * cube      the metal is a closed cube
 * opening   six plates have taken over and are on their way to their places
 * open      every plate rests in the formation, the metal marks the selected one
 * closing   the visitor is leaving and the plates fall back into the metal
 */
export type OverviewPhase = 'cube' | 'opening' | 'open' | 'closing';

interface OverviewState {
  phase: OverviewPhase;
  /** Project the visitor came back from. The formation then unfolds from that plate. */
  from: ProjectKey | null;
  selected: ProjectKey | null;
}

export const useOverview = create<OverviewState>(() => ({ phase: 'cube', from: null, selected: null }));

export const isProjectKey = (key: RouteKey | string | null | undefined): key is ProjectKey =>
  typeof key === 'string' && (PROJECT_KEYS as readonly string[]).includes(key);

const KEY = 'pr:project';

/** Remember the last project for this tab, so the overview can restore the selection. */
export function rememberProject(slug: string): void {
  try {
    window.sessionStorage.setItem(KEY, slug);
  } catch {
    /* Storage blocked: the overview starts with the first project. */
  }
}

export function rememberedProject(): string | null {
  try {
    return window.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}
