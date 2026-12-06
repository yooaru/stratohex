import type { BotAppearance, HatId, StageId } from './types';

export interface SkinPreset {
  id: string;
  label: string;
  colorHex: string;
  accentHex: string;
}

export interface HatPreset {
  id: HatId;
  label: string;
}

export interface StagePreset {
  id: StageId;
  name: string;
  tag: string;
  description: string;
  crackMs: number;
}

export const SKIN_PRESETS: readonly SkinPreset[] = [
  { id: 'c9-cyan', label: 'Cloud9 Cyan', colorHex: '#00AEEF', accentHex: '#E0F7FF' },
  { id: 'solar-gold', label: 'Solar Gold', colorHex: '#FACC15', accentHex: '#FEF9C3' },
  { id: 'cyber-pink', label: 'Cyber Magenta', colorHex: '#EC4899', accentHex: '#FCE7F3' },
  { id: 'emerald', label: 'Emerald Surge', colorHex: '#10B981', accentHex: '#D1FAE5' },
  { id: 'violet', label: 'Neon Violet', colorHex: '#8B5CF6', accentHex: '#EDE9FE' },
  { id: 'crimson', label: 'Crimson Pulse', colorHex: '#F43F5E', accentHex: '#FFE4E6' },
];

export const HAT_PRESETS: readonly HatPreset[] = [
  { id: 'antenna', label: 'Antenna' },
  { id: 'headset', label: 'Pro Headset' },
  { id: 'crown', label: 'Sky Crown' },
  { id: 'cat_ears', label: 'Cyber Ears' },
  { id: 'halo', label: 'Neon Halo' },
];

export const STAGE_PRESETS: readonly StagePreset[] = [
  {
    id: 'classic',
    name: 'ORBITAL CORE',
    tag: 'BALANCED',
    description: '3 full stacked hex decks (183 crumbling tiles). Pure sky-deck survival.',
    crackMs: 550,
  },
  {
    id: 'ring',
    name: 'VORTEX RING',
    tag: 'HIGH RISK',
    description: 'Massive center void on every deck — hug the ring & dash-bump rivals!',
    crackMs: 520,
  },
  {
    id: 'bounce',
    name: 'UPDRAFT LAB',
    tag: 'BOUNCE PADS',
    description: 'Faster crumble (380ms) + glowing emerald Bounce Pads launch you UP a deck!',
    crackMs: 380,
  },
  {
    id: 'bridges',
    name: 'SPLIT CITADEL',
    tag: 'DUEL ARENA',
    description: 'Two floating hex islands linked by a narrow bridge — cut off your rival!',
    crackMs: 500,
  },
];

export function getStagePreset(stage: StageId): StagePreset {
  return STAGE_PRESETS.find((s) => s.id === stage) ?? STAGE_PRESETS[0];
}

export const DEFAULT_P1_APPEARANCE: BotAppearance = {
  colorHex: SKIN_PRESETS[0].colorHex,
  accentHex: SKIN_PRESETS[0].accentHex,
  hat: 'headset',
};

export const DEFAULT_P2_APPEARANCE: BotAppearance = {
  colorHex: SKIN_PRESETS[1].colorHex,
  accentHex: SKIN_PRESETS[1].accentHex,
  hat: 'crown',
};

const PREFS_KEY = 'clouddrop3d_custom_prefs_v1';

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
      p1: parsed.p1?.colorHex ? parsed.p1 : { ...DEFAULT_P1_APPEARANCE },
      p2: parsed.p2?.colorHex ? parsed.p2 : { ...DEFAULT_P2_APPEARANCE },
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
