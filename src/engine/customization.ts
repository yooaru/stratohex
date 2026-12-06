import type { BotAppearance, ChassisId, HatId, StageId } from './types';

export interface SkinPreset {
  id: string;
  label: string;
  colorHex: string;
  accentHex: string;
}

export interface ChassisPreset {
  id: ChassisId;
  label: string;
}

export interface HatPreset {
  id: HatId;
  label: string;
}

export interface StageTheme {
  bgHex: number;
  fogHex: number;
  beamHex: number;
  cloudHex: number;
  cloudEmissiveHex: number;
  deckColors: readonly [string, string, string];
}

export interface StagePreset {
  id: StageId;
  name: string;
  tag: string;
  description: string;
  crackMs: number;
  theme: StageTheme;
}

export const SKIN_PRESETS: readonly SkinPreset[] = [
  { id: 'c9-cyan', label: 'Cloud9 Cyan', colorHex: '#00AEEF', accentHex: '#E0F7FF' },
  { id: 'solar-gold', label: 'Solar Gold', colorHex: '#FACC15', accentHex: '#FEF9C3' },
  { id: 'cyber-pink', label: 'Cyber Magenta', colorHex: '#EC4899', accentHex: '#FCE7F3' },
  { id: 'emerald', label: 'Emerald Surge', colorHex: '#10B981', accentHex: '#D1FAE5' },
  { id: 'violet', label: 'Neon Violet', colorHex: '#8B5CF6', accentHex: '#EDE9FE' },
  { id: 'crimson', label: 'Crimson Pulse', colorHex: '#F43F5E', accentHex: '#FFE4E6' },
];

export const CHASSIS_PRESETS: readonly ChassisPreset[] = [
  { id: 'runner', label: 'Runner' },
  { id: 'mech', label: 'Chibi Mech' },
  { id: 'aero', label: 'Aero Bot' },
];

export const HAT_PRESETS: readonly HatPreset[] = [
  { id: 'headset', label: 'Pro Headset' },
  { id: 'crown', label: 'Sky Crown' },
  { id: 'cat_ears', label: 'Cyber Ears' },
  { id: 'halo', label: 'Neon Halo' },
  { id: 'crest', label: 'Samurai Crest' },
  { id: 'horns', label: 'Cyber Horns' },
  { id: 'wings', label: 'Jetpack Wings' },
  { id: 'antenna', label: 'Antenna' },
];

export const STAGE_PRESETS: readonly StagePreset[] = [
  {
    id: 'classic',
    name: 'ORBITAL CORE',
    tag: 'CYBER NIGHT',
    description: '3 full stacked hex decks (183 crumbling tiles). Pure sky-deck survival.',
    crackMs: 550,
    theme: {
      bgHex: 0x060d1c,
      fogHex: 0x060d1c,
      beamHex: 0x00aeef,
      cloudHex: 0x1e3a5f,
      cloudEmissiveHex: 0x0b1d3a,
      deckColors: ['#00AEEF', '#6366F1', '#F59E0B'],
    },
  },
  {
    id: 'ring',
    name: 'VORTEX RING',
    tag: 'SUNSET VOID',
    description: 'Massive center void on every deck — hug the ring & dash-bump rivals!',
    crackMs: 520,
    theme: {
      bgHex: 0x160a22,
      fogHex: 0x160a22,
      beamHex: 0xf43f5e,
      cloudHex: 0x4c1d4f,
      cloudEmissiveHex: 0x260b2e,
      deckColors: ['#F43F5E', '#A855F7', '#F97316'],
    },
  },
  {
    id: 'bounce',
    name: 'UPDRAFT LAB',
    tag: 'BOUNCE PADS',
    description: 'Faster crumble (380ms) + glowing emerald Bounce Pads launch you UP a deck!',
    crackMs: 380,
    theme: {
      bgHex: 0x04171a,
      fogHex: 0x04171a,
      beamHex: 0x10b981,
      cloudHex: 0x134e4a,
      cloudEmissiveHex: 0x072625,
      deckColors: ['#06B6D4', '#14B8A6', '#84CC16'],
    },
  },
  {
    id: 'bridges',
    name: 'SPLIT CITADEL',
    tag: 'SYNTHWAVE',
    description: 'Two floating hex islands linked by a narrow bridge — cut off your rival!',
    crackMs: 500,
    theme: {
      bgHex: 0x0c0724,
      fogHex: 0x0c0724,
      beamHex: 0xa855f7,
      cloudHex: 0x312e81,
      cloudEmissiveHex: 0x171447,
      deckColors: ['#38BDF8', '#EC4899', '#FACC15'],
    },
  },
];

export function getStagePreset(stage: StageId): StagePreset {
  return STAGE_PRESETS.find((s) => s.id === stage) ?? STAGE_PRESETS[0];
}

export const DEFAULT_P1_APPEARANCE: BotAppearance = {
  colorHex: SKIN_PRESETS[0].colorHex,
  accentHex: SKIN_PRESETS[0].accentHex,
  chassis: 'runner',
  hat: 'headset',
};

export const DEFAULT_P2_APPEARANCE: BotAppearance = {
  colorHex: SKIN_PRESETS[1].colorHex,
  accentHex: SKIN_PRESETS[1].accentHex,
  chassis: 'mech',
  hat: 'crown',
};

const PREFS_KEY = 'stratohex_custom_prefs_v2';

export interface SavedCustomPrefs {
  p1: BotAppearance;
  p2: BotAppearance;
  stage: StageId;
}

export function loadCustomPrefs(): SavedCustomPrefs {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(PREFS_KEY) : null;
    if (!raw) {
      return { p1: { ...DEFAULT_P1_APPEARANCE }, p2: { ...DEFAULT_P2_APPEARANCE }, stage: 'classic' };
    }
    const parsed = JSON.parse(raw) as Partial<SavedCustomPrefs>;
    return {
      p1: parsed.p1?.colorHex && parsed.p1?.chassis ? parsed.p1 : { ...DEFAULT_P1_APPEARANCE },
      p2: parsed.p2?.colorHex && parsed.p2?.chassis ? parsed.p2 : { ...DEFAULT_P2_APPEARANCE },
      stage: parsed.stage && STAGE_PRESETS.some((s) => s.id === parsed.stage) ? parsed.stage : 'classic',
    };
  } catch {
    return { p1: { ...DEFAULT_P1_APPEARANCE }, p2: { ...DEFAULT_P2_APPEARANCE }, stage: 'classic' };
  }
}

export function saveCustomPrefs(prefs: SavedCustomPrefs): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    }
  } catch {
    // Ignore storage errors
  }
}
