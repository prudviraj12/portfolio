import type { ShapeId } from './metal/glsl/shapes';

/** Every place the metal can travel to. Project pages use their slug. */
export const ROUTE_KEYS = [
  'home',
  'about',
  'projects',
  'skills',
  'achievements',
  'education',
  'coding',
  'contact',
  'opd-triage',
  'gallery-organizer',
  'freelens-ai',
  'ledgerly',
  'coaltrack-ai',
  'digital-xerox',
  'lost',
] as const;
export type RouteKey = (typeof ROUTE_KEYS)[number];

export interface StageTheme {
  /** Form the metal takes for this destination. */
  shape: ShapeId;
  /** Colour of the large studio panel. This is "the light" of the section. */
  light: string;
  /** Quieter second colour in the low bounce. */
  fill: string;
  /** Walls of the studio. Only needed where the background is bright, so the metal belongs there. */
  room?: string;
  /** Colour of the metal itself. Neutral silver unless the destination calls for an anodised look. */
  tint: string;
  /** Strength of the coloured panels. */
  gain: number;
  roughness: number;
  /** Clear colour of the canvas behind the subject. */
  background: string;
  /** Resting rotation of the form, radians. */
  rotation: readonly [number, number, number];
  /** Slow idle turn. `sway` oscillates around the resting rotation, `spin` turns continuously. */
  motion: { kind: 'sway' | 'spin'; amount: number; speed: number };
  /** Extra size so that every silhouette has the same visual weight. */
  weight: number;
  /** Two CSS colours used by the page for accents. Contrast checked against the page background. */
  accent: string;
  accentSoft: string;
  /** Quiet text, where the usual grey would be too weak on the background. */
  quiet?: string;
}

const SILVER = '#EDEEF1';
const INK = '#080808';

export const STAGE_THEMES: Record<RouteKey, StageTheme> = {
  home: {
    shape: 'idle',
    light: '#A8C7FA',
    fill: '#C0C0C0',
    tint: SILVER,
    gain: 0.95,
    roughness: 0.03,
    background: INK,
    rotation: [-0.12, 0.3, 0],
    motion: { kind: 'spin', amount: 1, speed: 0.085 },
    weight: 1.0,
    accent: '#A8C7FA',
    accentSoft: '#C0C0C0',
  },
  about: {
    shape: 'pr',
    light: '#EFEDE8',
    fill: '#C9C7C2',
    tint: '#F1F0EE',
    gain: 0.95,
    roughness: 0.028,
    background: INK,
    rotation: [0.05, -0.3, 0],
    motion: { kind: 'sway', amount: 0.24, speed: 0.55 },
    weight: 1.04,
    accent: '#E5E4E2',
    accentSoft: '#B9B8B5',
  },
  projects: {
    shape: 'cube',
    light: '#A8C7FA',
    fill: '#5F7FB8',
    tint: SILVER,
    gain: 1.05,
    roughness: 0.035,
    background: INK,
    rotation: [0.44, -0.68, 0],
    motion: { kind: 'sway', amount: 0.3, speed: 0.45 },
    weight: 0.86,
    accent: '#A8C7FA',
    accentSoft: '#7D9CD3',
  },
  skills: {
    shape: 'nodes',
    light: '#A78BFA',
    fill: '#5B3FB0',
    tint: SILVER,
    gain: 1.15,
    roughness: 0.03,
    background: INK,
    rotation: [0.1, 0.2, 0],
    motion: { kind: 'spin', amount: 1, speed: 0.18 },
    weight: 1.06,
    accent: '#B9A3FF',
    accentSoft: '#8F7BD8',
  },
  achievements: {
    shape: 'trophy',
    light: '#F3D9A4',
    fill: '#A67B3A',
    tint: '#F6E7C8',
    gain: 1.05,
    roughness: 0.032,
    background: INK,
    rotation: [0.08, 0.28, 0],
    motion: { kind: 'sway', amount: 0.4, speed: 0.5 },
    weight: 1.02,
    accent: '#F0D9A8',
    accentSoft: '#BFA673',
  },
  education: {
    shape: 'book',
    light: '#4ADE9A',
    fill: '#166B49',
    tint: SILVER,
    gain: 1.05,
    roughness: 0.04,
    background: INK,
    rotation: [0.06, -0.26, 0],
    motion: { kind: 'sway', amount: 0.22, speed: 0.5 },
    weight: 1.0,
    accent: '#5FE3A8',
    accentSoft: '#3E9E77',
  },
  coding: {
    shape: 'brackets',
    light: '#5CE1F2',
    fill: '#1B7687',
    tint: SILVER,
    gain: 1.1,
    roughness: 0.03,
    background: INK,
    rotation: [0.06, -0.24, 0],
    motion: { kind: 'sway', amount: 0.26, speed: 0.55 },
    weight: 1.04,
    accent: '#6BE4F3',
    accentSoft: '#46A3B0',
  },
  contact: {
    shape: 'envelope',
    light: '#FFB454',
    fill: '#9A5A12',
    tint: SILVER,
    gain: 1.05,
    roughness: 0.035,
    background: INK,
    rotation: [0.12, -0.34, 0.03],
    motion: { kind: 'sway', amount: 0.24, speed: 0.5 },
    weight: 0.98,
    accent: '#FFC06B',
    accentSoft: '#C48A3F',
  },
  'opd-triage': {
    shape: 'heart',
    light: '#FF4650',
    fill: '#6E0F18',
    tint: '#E4212F',
    gain: 1.0,
    roughness: 0.035,
    background: INK,
    rotation: [0.05, -0.36, 0],
    motion: { kind: 'sway', amount: 0.2, speed: 0.5 },
    weight: 1.06,
    accent: '#FF6B72',
    accentSoft: '#4A8DFF',
  },
  'gallery-organizer': {
    shape: 'phone',
    light: '#C9B8FF',
    fill: '#7D6BC4',
    tint: '#EFEBFA',
    gain: 1.15,
    roughness: 0.05,
    background: '#0B0912',
    rotation: [0.08, -0.38, 0.04],
    motion: { kind: 'sway', amount: 0.22, speed: 0.5 },
    weight: 1.06,
    accent: '#D3C4FF',
    accentSoft: '#A493DE',
  },
  'freelens-ai': {
    shape: 'core',
    light: '#8B5CFF',
    fill: '#4316B8',
    tint: '#E7E2F7',
    gain: 1.35,
    roughness: 0.03,
    background: '#050308',
    rotation: [0.2, 0.3, 0],
    motion: { kind: 'spin', amount: 1, speed: 0.22 },
    weight: 1.08,
    accent: '#A98BFF',
    accentSoft: '#7647F0',
  },
  ledgerly: {
    shape: 'coin',
    light: '#34C98A',
    fill: '#0F5F41',
    tint: '#F3EFE2',
    gain: 1.05,
    roughness: 0.035,
    room: '#3C4A40',
    background: '#111513',
    rotation: [0.06, -0.5, 0.05],
    motion: { kind: 'sway', amount: 0.6, speed: 0.6 },
    weight: 1.02,
    accent: '#55D39C',
    accentSoft: '#EFE9DA',
  },
  'coaltrack-ai': {
    shape: 'helmet',
    light: '#FFB020',
    fill: '#7A4A06',
    tint: '#EDE9E2',
    gain: 1.1,
    roughness: 0.06,
    background: '#0A0908',
    rotation: [0.12, -0.1, 0],
    motion: { kind: 'sway', amount: 0.28, speed: 0.45 },
    weight: 1.0,
    accent: '#FFBC45',
    accentSoft: '#A87A34',
  },
  'digital-xerox': {
    shape: 'sheet',
    light: '#F3EAD8',
    fill: '#5F82FF',
    tint: '#F6F3EC',
    gain: 1.12,
    roughness: 0.05,
    room: '#2A50F0',
    /* The only page that opens on a full field of colour. */
    background: '#1D3FD1',
    rotation: [0.1, -0.46, -0.3],
    motion: { kind: 'sway', amount: 0.26, speed: 0.6 },
    weight: 1.04,
    accent: '#7D9DFF',
    accentSoft: '#F1E8D6',
    quiet: '#D9E0FC',
  },
  lost: {
    shape: 'lost',
    light: '#A8C7FA',
    fill: '#54627A',
    tint: SILVER,
    gain: 1,
    roughness: 0.03,
    background: INK,
    rotation: [0.05, -0.22, 0],
    motion: { kind: 'sway', amount: 0.26, speed: 0.6 },
    weight: 1.06,
    accent: '#A8C7FA',
    accentSoft: '#C0C0C0',
  },
};

export const PROJECT_KEYS = [
  'opd-triage',
  'gallery-organizer',
  'freelens-ai',
  'ledgerly',
  'coaltrack-ai',
  'digital-xerox',
] as const satisfies readonly RouteKey[];
export type ProjectKey = (typeof PROJECT_KEYS)[number];

export const isRouteKey = (value: string): value is RouteKey =>
  (ROUTE_KEYS as readonly string[]).includes(value);

/** Resolve a pathname to the key that owns its form and light. */
export function routeKeyFromPath(pathname: string): RouteKey {
  const path = pathname.split(/[?#]/)[0]!.replace(/\/+$/, '') || '/';
  if (path === '/') return 'home';
  const [, first, second] = path.split('/');
  /* Projects added later by the owner share the overview's form and light. */
  if (first === 'projects' && second) {
    return (PROJECT_KEYS as readonly string[]).includes(second) ? (second as RouteKey) : 'projects';
  }
  return (ROUTE_KEYS as readonly string[]).includes(first ?? '') && first !== 'home' && first !== 'lost'
    ? (first as RouteKey)
    : first === 'privacy' || first === 'credits' || first === 'play'
      ? 'home'
      : 'lost';
}
