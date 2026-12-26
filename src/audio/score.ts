import type { RouteKey } from '@/stage/themes';

export type Texture = 'air' | 'wind' | 'drops' | 'bells' | 'pulse' | 'hum' | 'heart' | 'paper';

export interface Bed {
  /** MIDI notes of the chord, lowest first. All beds share one scale, so any two can overlap. */
  chord: readonly number[];
  /** Brightness of the pad, in hertz. */
  cutoff: number;
  textures: readonly Texture[];
  /** Balance between sections that are dense and sections that are almost silent. */
  level: number;
}

/** What each section sounds like. D major and its relatives throughout. */
export const BEDS: Record<RouteKey, Bed> = {
  home: { chord: [38, 45, 52, 54, 61], cutoff: 720, textures: ['air'], level: 1 },
  about: { chord: [43, 50, 54, 59], cutoff: 820, textures: ['air'], level: 0.95 },
  projects: { chord: [38, 45, 50, 57, 64], cutoff: 900, textures: ['air', 'bells'], level: 0.95 },
  skills: { chord: [35, 42, 50, 57, 61], cutoff: 760, textures: ['drops'], level: 0.95 },
  achievements: { chord: [45, 52, 59, 61], cutoff: 1050, textures: ['bells', 'air'], level: 0.9 },
  education: { chord: [40, 47, 55, 62], cutoff: 640, textures: ['paper'], level: 0.95 },
  coding: { chord: [42, 49, 52, 57], cutoff: 980, textures: ['pulse'], level: 0.85 },
  contact: { chord: [43, 50, 57, 62], cutoff: 700, textures: ['wind'], level: 0.95 },
  'opd-triage': { chord: [38, 45, 52], cutoff: 520, textures: ['heart'], level: 0.8 },
  'gallery-organizer': { chord: [43, 50, 57, 59, 66], cutoff: 1100, textures: ['drops', 'air'], level: 0.85 },
  'freelens-ai': { chord: [35, 42, 49, 52], cutoff: 560, textures: ['hum', 'drops'], level: 0.95 },
  ledgerly: { chord: [40, 47, 54, 59], cutoff: 780, textures: ['paper', 'air'], level: 0.9 },
  'coaltrack-ai': { chord: [26, 33, 38, 45], cutoff: 380, textures: ['wind', 'drops'], level: 1 },
  'digital-xerox': { chord: [45, 52, 54, 61], cutoff: 900, textures: ['pulse', 'paper'], level: 0.8 },
  lost: { chord: [38, 44, 50, 57], cutoff: 560, textures: ['wind'], level: 0.9 },
};

export const CUES = [
  'preview',
  'press',
  'depart',
  'arrive',
  'tick',
  'confirm',
  'undo',
  'refuse',
  'page',
  'kick',
  'score',
  'shimmer',
] as const;
export type Cue = (typeof CUES)[number];

export const frequency = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
