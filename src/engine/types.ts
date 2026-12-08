export type GameScreen = 'attract' | 'ready' | 'countdown' | 'playing' | 'results';

export type PlayMode = 'solo' | 'duel' | 'online';

export type StageId = 'crossfire' | 'bridges' | 'bounce' | 'ring' | 'hourglass' | 'classic';

export type ChassisId = 'runner' | 'mech' | 'aero';

export type HatId =
  | 'antenna'
  | 'headset'
  | 'crown'
  | 'cat_ears'
  | 'halo'
  | 'crest'
  | 'horns'
  | 'wings';

export type PowerUpKind = 'shield' | 'turbo' | 'cryo';

export type SkyEventKind = 'meteor' | 'low_grav' | 'shard_shower';

export type TileKind = 'normal' | 'bounce';

export type TileState = 'solid' | 'cracking' | 'falling' | 'gone';

export type TierRank = 'ROOKIE' | 'CHALLENGER' | 'PRO' | 'ALL-STAR' | 'SKY KING';

export interface BotAppearance {
  colorHex: string;
  accentHex: string;
  chassis: ChassisId;
  hat: HatId;
}

export interface HexTile {
  id: number;
  deck: number;
  q: number;
  r: number;
  kind: TileKind;
  x: number;
  baseY: number;
  y: number;
  z: number;
  vy: number;
  rotX: number;
  rotZ: number;
  state: TileState;
  crackTimerMs: number;
  fallTimerMs: number;
}

export interface PlayerInputState {
  moveX: number;
  moveZ: number;
  jumpPressed: boolean;
  dashPressed: boolean;
}

export interface CloudBot {
  id: string;
  name: string;
  isHuman: boolean;
  playerSlot: 1 | 2 | null;
  colorHex: string;
  accentHex: string;
  chassis: ChassisId;
  hat: HatId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facingAngle: number;
  grounded: boolean;
  coyoteMs: number;
  jumpBufferMs: number;
  dashTimerMs: number;
  dashCooldownMs: number;
  dashDirX: number;
  dashDirZ: number;
  shieldMs: number;
  turboMs: number;
  cryoMs: number;
  squashScale: number;
  alive: boolean;
  eliminatedAtMs: number | null;
  score: number;
  shardsCollected: number;
  tilesDropped: number;
  knockouts: number;
  lastBumpedBy: string | null;
  lastBumpedAtMs: number;
  shadowY: number | null;
}

export interface SkyShard {
  id: number;
  deck: number;
  tileId: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

export interface PowerUpPickup {
  id: number;
  kind: PowerUpKind;
  deck: number;
  tileId: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

export interface MeteorStrike {
  id: number;
  tileId: number;
  x: number;
  targetY: number;
  y: number;
  z: number;
  warningMs: number;
  maxWarningMs: number;
  impacted: boolean;
}

export interface ActiveSkyEvent {
  kind: SkyEventKind;
  label: string;
  remainingMs: number;
}

export type ArenaEvent =
  | { type: 'countdown_tick'; value: number }
  | { type: 'jump'; botId: string }
  | { type: 'land'; botId: string; x: number; y: number; z: number }
  | { type: 'bounce'; botId: string; x: number; y: number; z: number }
  | { type: 'dash'; botId: string }
  | { type: 'bump'; attackerId: string; victimId: string; reflected?: boolean }
  | { type: 'tile_crack'; deck: number }
  | { type: 'reforge'; botId: string; x: number; y: number; z: number }
  | { type: 'callout'; label: string; colorHex: string; botId?: string; x?: number; y?: number; z?: number }
  | { type: 'shard'; botId: string; x: number; y: number; z: number }
  | { type: 'powerup'; botId: string; kind: PowerUpKind; x: number; y: number; z: number }
  | { type: 'sky_event'; kind: SkyEventKind; label: string }
  | { type: 'meteor_impact'; x: number; y: number; z: number }
  | { type: 'eliminated'; botId: string; name: string; killerId: string | null }
  | { type: 'round_end'; result: RoundResult };

export interface BotStanding {
  id: string;
  name: string;
  isHuman: boolean;
  playerSlot: 1 | 2 | null;
  colorHex: string;
  alive: boolean;
  placement: number;
  score: number;
  survivalSec: number;
  shardsCollected: number;
  knockouts: number;
}

export interface RoundResult {
  mode: PlayMode;
  stage: StageId;
  seed: string;
  winnerName: string;
  winnerIsHuman: boolean;
  primaryCallsign: string;
  primaryScore: number;
  primaryPlacement: number;
  primaryTier: TierRank;
  primarySurvivalSec: number;
  primaryShards: number;
  primaryKnockouts: number;
  standings: BotStanding[];
  completedAt: string;
}

export interface ArenaSnapshot {
  screen: GameScreen;
  mode: PlayMode;
  stage: StageId;
  seed: string;
  elapsedMs: number;
  remainingMs: number;
  overdrive: boolean;
  countdownValue: number;
  aliveCount: number;
  activeEvent: ActiveSkyEvent | null;
  tiles: readonly HexTile[];
  bots: readonly CloudBot[];
  shards: readonly SkyShard[];
  powerUps: readonly PowerUpPickup[];
  meteors: readonly MeteorStrike[];
  lastResult: RoundResult | null;
}
