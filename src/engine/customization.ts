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
  skyTopHex: number;
  skyHorizonHex: number;
  skyBottomHex: number;
  sunHex: number;
  ambientSkyHex: number;
  ambientGroundHex: number;
  keyLightHex: number;
  rimLightHex: number;
  accentCss: string;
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
  { id: 'cyber-pink', label: 'Hyper Magenta', colorHex: '#EC4899', accentHex: '#FCE7F3' },
  { id: 'emerald', label: 'Emerald Surge', colorHex: '#10B981', accentHex: '#D1FAE5' },
  { id: 'violet', label: 'Aether Violet', colorHex: '#8B5CF6', accentHex: '#EDE9FE' },
  { id: 'crimson', label: 'Apex Crimson', colorHex: '#F43F5E', accentHex: '#FFE4E6' },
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
  { id: 'wings', label: 'Aero Wings' },
  { id: 'antenna', label: 'Telemetry Fin' },
];

export const STAGE_PRESETS: readonly StagePreset[] = [
  {
    id: 'crossfire',
    name: 'NEXUS CROSS',
    tag: '+ / X MORPH',
    description: '4-lane crossway on L1, rotated X-star on L2, diamond sanctuary + repulsors on L3.',
    crackMs: 520,
    theme: {
      bgHex: 0x09162e,
      fogHex: 0x0d2144,
      beamHex: 0x00aeef,
      cloudHex: 0x3b6ca8,
      cloudEmissiveHex: 0x10284c,
      skyTopHex: 0x050e21,
      skyHorizonHex: 0x1a569e,
      skyBottomHex: 0x08152c,
      sunHex: 0x7dd3fc,
      ambientSkyHex: 0xbae6fd,
      ambientGroundHex: 0x1e2952,
      keyLightHex: 0xf8fcff,
      rimLightHex: 0x00aeef,
      accentCss: '#00AEEF',
      deckColors: ['#0EA5E9', '#818CF8', '#F59E0B'],
    },
  },
  {
    id: 'bounce',
    name: 'UPDRAFT TRIAD',
    tag: '3-WING TURBINE',
    description: '3-petal aerospace propeller with 12 emerald Repulsor Pads for vertical clutch saves.',
    crackMs: 400,
    theme: {
      bgHex: 0x071d22,
      fogHex: 0x0b2a30,
      beamHex: 0x10b981,
      cloudHex: 0x1e6b68,
      cloudEmissiveHex: 0x0a2e30,
      skyTopHex: 0x04131c,
      skyHorizonHex: 0x0e6b6b,
      skyBottomHex: 0x051a20,
      sunHex: 0x6ee7b7,
      ambientSkyHex: 0xa7f3d0,
      ambientGroundHex: 0x0f2e36,
      keyLightHex: 0xf0fdfa,
      rimLightHex: 0x34d399,
      accentCss: '#10B981',
      deckColors: ['#06B6D4', '#10B981', '#84CC16'],
    },
  },
  {
    id: 'bridges',
    name: 'SPLIT CITADEL',
    tag: 'TWIN BRIDGES',
    description: 'Twin fortress bastions linked by flanking sky-bridges — cut off rival rotations.',
    crackMs: 500,
    theme: {
      bgHex: 0x110c2b,
      fogHex: 0x19123d,
      beamHex: 0xc084fc,
      cloudHex: 0x4c3f91,
      cloudEmissiveHex: 0x1c154a,
      skyTopHex: 0x09061d,
      skyHorizonHex: 0x5b2d90,
      skyBottomHex: 0x100b29,
      sunHex: 0xf472b6,
      ambientSkyHex: 0xe9d5ff,
      ambientGroundHex: 0x22164a,
      keyLightHex: 0xfaf5ff,
      rimLightHex: 0xc084fc,
      accentCss: '#C084FC',
      deckColors: ['#38BDF8', '#EC4899', '#FACC15'],
    },
  },
  {
    id: 'ring',
    name: 'DIAMOND VORTEX',
    tag: 'HOLLOW RHOMBUS',
    description: 'Angular hollow diamond caldera — dominate corner bastions & dash-bump into the void.',
    crackMs: 510,
    theme: {
      bgHex: 0x1b0f26,
      fogHex: 0x261433,
      beamHex: 0xfb7185,
      cloudHex: 0x8f3f63,
      cloudEmissiveHex: 0x381329,
      skyTopHex: 0x120a24,
      skyHorizonHex: 0x9a3456,
      skyBottomHex: 0x1b0d24,
      sunHex: 0xfdba74,
      ambientSkyHex: 0xfecdd3,
      ambientGroundHex: 0x311438,
      keyLightHex: 0xfff3e0,
      rimLightHex: 0xf43f5e,
      accentCss: '#FB7185',
      deckColors: ['#F43F5E', '#A855F7', '#F59E0B'],
    },
  },
  {
    id: 'hourglass',
    name: 'MID CHOKE',
    tag: 'HOURGLASS',
    description: 'Wide North & South courtyards tapering into a razor-thin central mid control bridge.',
    crackMs: 490,
    theme: {
      bgHex: 0x18100a,
      fogHex: 0x26180f,
      beamHex: 0xf59e0b,
      cloudHex: 0x7c4a21,
      cloudEmissiveHex: 0x331a08,
      skyTopHex: 0x120b07,
      skyHorizonHex: 0x92400e,
      skyBottomHex: 0x180e08,
      sunHex: 0xfde047,
      ambientSkyHex: 0xfef3c7,
      ambientGroundHex: 0x381d0b,
      keyLightHex: 0xfffbeb,
      rimLightHex: 0xf59e0b,
      accentCss: '#F59E0B',
      deckColors: ['#F59E0B', '#EF4444', '#38BDF8'],
    },
  },
  {
    id: 'classic',
    name: 'ORBITAL CORE',
    tag: 'CLASSIC HEX',
    description: 'Classic 3-deck full hex core (183 plates) for traditional survival showdowns.',
    crackMs: 550,
    theme: {
      bgHex: 0x0b1730,
      fogHex: 0x0f2042,
      beamHex: 0x38bdf8,
      cloudHex: 0x3b6ca8,
      cloudEmissiveHex: 0x10284c,
      skyTopHex: 0x061024,
      skyHorizonHex: 0x1a4b8c,
      skyBottomHex: 0x09162e,
      sunHex: 0x7dd3fc,
      ambientSkyHex: 0xbae6fd,
      ambientGroundHex: 0x1e2952,
      keyLightHex: 0xf8fcff,
      rimLightHex: 0x38bdf8,
      accentCss: '#38BDF8',
      deckColors: ['#0EA5E9', '#6366F1', '#F59E0B'],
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

const PREFS_KEY = 'stratohex_custom_prefs_v3';

export interface SavedCustomPrefs {
  p1: BotAppearance;
  p2: BotAppearance;
  stage: StageId;
}

export function loadCustomPrefs(): SavedCustomPrefs {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(PREFS_KEY) : null;
    if (!raw) {
      return { p1: { ...DEFAULT_P1_APPEARANCE }, p2: { ...DEFAULT_P2_APPEARANCE }, stage: 'crossfire' };
    }
    const parsed = JSON.parse(raw) as Partial<SavedCustomPrefs>;
    return {
      p1: parsed.p1?.colorHex && parsed.p1?.chassis ? parsed.p1 : { ...DEFAULT_P1_APPEARANCE },
      p2: parsed.p2?.colorHex && parsed.p2?.chassis ? parsed.p2 : { ...DEFAULT_P2_APPEARANCE },
      stage: parsed.stage && STAGE_PRESETS.some((s) => s.id === parsed.stage) ? parsed.stage : 'crossfire',
    };
  } catch {
    return { p1: { ...DEFAULT_P1_APPEARANCE }, p2: { ...DEFAULT_P2_APPEARANCE }, stage: 'crossfire' };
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
