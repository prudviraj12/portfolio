import { create } from 'zustand';
import type { RouteKey } from './themes';

export type StageMode = 'pending' | 'webgl' | 'static';
export type StaticReason = 'no-webgl' | 'low-power' | 'failed' | 'preference';
export type QualityTier = 'high' | 'medium' | 'low';
/**
 * idle       nothing is moving between routes
 * departing  a link was activated, the next page is still on its way
 * arriving   the next page is in the document and the metal is settling into it
 */
export type TravelPhase = 'idle' | 'departing' | 'arriving';

interface StageState {
  mode: StageMode;
  staticReason: StaticReason | null;
  tier: QualityTier;
  motion: 'full' | 'reduced';
  /** Route currently in the document. */
  route: RouteKey;
  /** Route before this one in the same visit. Null after a direct load. */
  cameFrom: RouteKey | null;
  /** Route the visitor asked for, until it is in the document. */
  destination: RouteKey | null;
  phase: TravelPhase;
  /** Destination being previewed from hover or keyboard focus. */
  preview: RouteKey | null;
  intro: 'waiting' | 'playing' | 'done';
  /** Scene keys whose code and geometry are ready. */
  readyScene: RouteKey | null;
  overlayOpen: boolean;
}

/** The one place that knows what the stage is doing. Per-frame values live in the runtime, not here. */
export const useStage = create<StageState>(() => ({
  mode: 'pending',
  staticReason: null,
  tier: 'medium',
  motion: 'full',
  route: 'home',
  cameFrom: null,
  destination: null,
  phase: 'idle',
  preview: null,
  intro: 'waiting',
  readyScene: null,
  overlayOpen: false,
}));

export const stageState = () => useStage.getState();
export const setStage = (patch: Partial<StageState>): void => useStage.setState(patch);
