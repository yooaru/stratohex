import { computeAiBotInput } from './aiBot';
import {
  DEFAULT_P1_APPEARANCE,
  DEFAULT_P2_APPEARANCE,
  getStagePreset,
} from './customization';
import {
  HEX_TILE_THICKNESS,
  buildThreeDeckArena,
  findSupportingTile,
  getSpawnPositions,
} from './hexGrid';
import { createRng, getDailyBoothSeed, sanitizeSeed } from './rng';
import type {
  ActiveSkyEvent,
  ArenaEvent,
  ArenaSnapshot,
  BotAppearance,
  BotStanding,
  ChassisId,
  CloudBot,
  GameScreen,
  HatId,
  HexTile,
  MeteorStrike,
  PlayMode,
  PlayerInputState,
  PowerUpKind,
  PowerUpPickup,
  RoundResult,
  SkyEventKind,
  SkyShard,
  StageId,
  TierRank,
} from './types';

export const ROUND_MAX_MS = 60_000;
const COUNTDOWN_STEP_MS = 600;
const COUNTDOWN_TOTAL_MS = COUNTDOWN_STEP_MS * 3;
const MAX_DT_MS = 50;

const BASE_GRAVITY = -28.0;
const LOW_GRAVITY = -16.8;
const MOVE_SPEED = 6.4;
const TURBO_MULTIPLIER = 1.35;
const JUMP_VELOCITY = 11.2;
const BOUNCE_VELOCITY = 18.8;
const COYOTE_MS = 120;
const JUMP_BUFFER_MS = 120;
const DASH_DURATION_MS = 180;
const DASH_COOLDOWN_MS = 2200;
const DASH_SPEED = 15.5;
const KNOCKBACK_SPEED = 11.5;
const BOT_RADIUS = 0.48;

const TILE_FALL_MAX_MS = 1300;
const ELIMINATION_Y = -6.5;

const SHARD_POINTS = 250;
const POWERUP_POINTS = 120;
const KNOCKOUT_POINTS = 300;
const VICTORY_BONUS = 1500;
const MAX_ACTIVE_SHARDS = 3;
const MAX_ACTIVE_POWERUPS = 2;

const SHIELD_DURATION_MS = 5000;
const TURBO_DURATION_MS = 4500;
const CRYO_DURATION_MS = 4000;

const SKY_EVENT_FIRST_MS = 11_000;
const SKY_EVENT_INTERVAL_MS = 14_000;
const SKY_EVENT_DURATION_MS = 7000;
const METEOR_WARNING_MS = 1400;
const OVERDRIVE_START_MS = ROUND_MAX_MS - 15_000;
const STORM_COLLAPSE_INTERVAL_MS = 1500;
const REFORGE_POINTS = 60;
const CLUTCH_RECOVERY_POINTS = 100;
const SHIELD_PARRY_POINTS = 150;

type EventListener = (event: ArenaEvent) => void;

const EMPTY_INPUT: PlayerInputState = {
  moveX: 0,
  moveZ: 0,
  jumpPressed: false,
  dashPressed: false,
};

function sanitizeName(raw: string | undefined, fallback: string): string {
  const cleaned = (raw ?? '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function getTierRank(score: number): TierRank {
  if (score >= 7000) return 'SKY KING';
  if (score >= 5500) return 'ALL-STAR';
  if (score >= 4000) return 'PRO';
  if (score >= 2500) return 'CHALLENGER';
  return 'ROOKIE';
}

export interface RoundConfig {
  mode: PlayMode;
  stage: StageId;
  p1Name?: string;
  p2Name?: string;
  p1Appearance?: BotAppearance;
  p2Appearance?: BotAppearance;
  seed?: string;
}

export class ArenaEngine {
  private screen: GameScreen = 'ready';
  private mode: PlayMode = 'solo';
  private stage: StageId = 'crossfire';
  private seed: string;
  private rng: () => number;

  private p1Appearance: BotAppearance = { ...DEFAULT_P1_APPEARANCE };
  private p2Appearance: BotAppearance = { ...DEFAULT_P2_APPEARANCE };

  private countdownRemainingMs = 0;
  private lastCountdownTick = 0;
  private elapsedMs = 0;
  private overdriveAnnounced = false;
  private stormCollapseCooldownMs = STORM_COLLAPSE_INTERVAL_MS;

  private tiles: HexTile[] = [];
  private bots: CloudBot[] = [];
  private shards: SkyShard[] = [];
  private powerUps: PowerUpPickup[] = [];
  private meteors: MeteorStrike[] = [];
  private activeEvent: ActiveSkyEvent | null = null;
  private nextSkyEventAtMs = SKY_EVENT_FIRST_MS;

  private nextShardId = 1;
  private nextPowerUpId = 1;
  private nextMeteorId = 1;
  private shardSpawnCooldownMs = 2000;
  private powerUpSpawnCooldownMs = 4200;

  private lastResult: RoundResult | null = null;
  private listeners = new Set<EventListener>();

  constructor(initialSeed?: string) {
    this.seed = sanitizeSeed(initialSeed ?? getDailyBoothSeed());
    this.rng = createRng(this.seed);
    this.tiles = buildThreeDeckArena(this.stage);
    this.bots = this.createBots('solo', this.stage, 'PLAYER-1', 'PLAYER-2', false);
  }

  public onEvent(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: ArenaEvent): void {
    for (const l of this.listeners) l(event);
  }

  public setSeed(seed: string): void {
    this.seed = sanitizeSeed(seed);
  }

  public previewConfig(cfg: {
    mode?: PlayMode;
    stage?: StageId;
    p1Appearance?: BotAppearance;
    p2Appearance?: BotAppearance;
    p1Name?: string;
    p2Name?: string;
  }): void {
    if (cfg.mode) this.mode = cfg.mode;
    if (cfg.stage) this.stage = cfg.stage;
    if (cfg.p1Appearance) this.p1Appearance = { ...cfg.p1Appearance };
    if (cfg.p2Appearance) this.p2Appearance = { ...cfg.p2Appearance };
    if (this.screen === 'ready') {
      this.tiles = buildThreeDeckArena(this.stage);
      this.bots = this.createBots(
        this.mode,
        this.stage,
        cfg.p1Name ?? 'PLAYER-1',
        cfg.p2Name ?? 'PLAYER-2',
        false,
      );
    }
  }

  private createBots(
    mode: PlayMode,
    stage: StageId,
    p1Name: string,
    p2Name: string,
    allAi: boolean,
  ): CloudBot[] {
    const spawns = getSpawnPositions(stage);
    const hasP2Human = !allAi && (mode === 'duel' || mode === 'online');

    const specs: Array<{
      id: string;
      name: string;
      isHuman: boolean;
      slot: 1 | 2 | null;
      color: string;
      accent: string;
      chassis: ChassisId;
      hat: HatId;
    }> = [
      {
        id: 'p1',
        name: allAi ? 'STRATOS-AI' : sanitizeName(p1Name, 'PLAYER-1'),
        isHuman: !allAi,
        slot: allAi ? null : 1,
        color: this.p1Appearance.colorHex,
        accent: this.p1Appearance.accentHex,
        chassis: this.p1Appearance.chassis,
        hat: this.p1Appearance.hat,
      },
      {
        id: 'p2',
        name: allAi
          ? 'NOVA-BOT'
          : hasP2Human
            ? sanitizeName(p2Name, 'PLAYER-2')
            : 'NOVA-BOT',
        isHuman: hasP2Human,
        slot: hasP2Human ? 2 : null,
        color: this.p2Appearance.colorHex,
        accent: this.p2Appearance.accentHex,
        chassis: hasP2Human ? this.p2Appearance.chassis : 'mech',
        hat: hasP2Human ? this.p2Appearance.hat : 'crest',
      },
      {
        id: 'bot3',
        name: 'APEX-BOT',
        isHuman: false,
        slot: null,
        color: '#FB7185',
        accent: '#FFE4E6',
        chassis: 'aero',
        hat: 'cat_ears',
      },
      {
        id: 'bot4',
        name: 'VOLT-BOT',
        isHuman: false,
        slot: null,
        color: '#34D399',
        accent: '#D1FAE5',
        chassis: 'runner',
        hat: 'wings',
      },
    ];

    return specs.map((spec, idx) => {
      const sp = spawns[idx];
      return {
        id: spec.id,
        name: spec.name,
        isHuman: spec.isHuman,
        playerSlot: spec.slot,
        colorHex: spec.color,
        accentHex: spec.accent,
        chassis: spec.chassis,
        hat: spec.hat,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        vx: 0,
        vy: 0,
        vz: 0,
        facingAngle: sp.facing,
        grounded: true,
        coyoteMs: COYOTE_MS,
        jumpBufferMs: 0,
        dashTimerMs: 0,
        dashCooldownMs: 0,
        dashDirX: Math.sin(sp.facing),
        dashDirZ: Math.cos(sp.facing),
        shieldMs: 0,
        turboMs: 0,
        cryoMs: 0,
        squashScale: 1,
        alive: true,
        eliminatedAtMs: null,
        score: 0,
        shardsCollected: 0,
        tilesDropped: 0,
        knockouts: 0,
        lastBumpedBy: null,
        lastBumpedAtMs: -99999,
        shadowY: sp.y - 0.05,
      };
    });
  }

  public startRound(cfg: RoundConfig): void {
    this.mode = cfg.mode;
    this.stage = cfg.stage;
    if (cfg.p1Appearance) this.p1Appearance = { ...cfg.p1Appearance };
    if (cfg.p2Appearance) this.p2Appearance = { ...cfg.p2Appearance };
    if (cfg.seed !== undefined) this.seed = sanitizeSeed(cfg.seed);

    this.rng = createRng(this.seed);
    this.tiles = buildThreeDeckArena(this.stage);
    this.bots = this.createBots(
      this.mode,
      this.stage,
      cfg.p1Name ?? 'PLAYER-1',
      cfg.p2Name ?? 'PLAYER-2',
      false,
    );
    this.shards = [];
    this.powerUps = [];
    this.meteors = [];
    this.activeEvent = null;
    this.nextSkyEventAtMs = SKY_EVENT_FIRST_MS;
    this.nextShardId = 1;
    this.nextPowerUpId = 1;
    this.nextMeteorId = 1;
    this.shardSpawnCooldownMs = 1400;
    this.powerUpSpawnCooldownMs = 4500;
    this.elapsedMs = 0;
    this.overdriveAnnounced = false;
    this.stormCollapseCooldownMs = STORM_COLLAPSE_INTERVAL_MS;
    this.lastResult = null;
    this.screen = 'countdown';
    this.countdownRemainingMs = COUNTDOWN_TOTAL_MS;
    this.lastCountdownTick = 3;
    this.emit({ type: 'countdown_tick', value: 3 });
  }

  public enterAttract(): void {
    this.screen = 'attract';
    this.rng = createRng(`${this.seed}-ATTRACT-${Math.floor(Math.random() * 999)}`);
    this.tiles = buildThreeDeckArena(this.stage);
    this.bots = this.createBots('solo', this.stage, 'STRATOS-AI', 'NOVA-BOT', true);
    this.shards = [];
    this.powerUps = [];
    this.meteors = [];
    this.activeEvent = null;
    this.nextSkyEventAtMs = 9000;
    this.elapsedMs = 0;
    this.overdriveAnnounced = false;
    this.stormCollapseCooldownMs = STORM_COLLAPSE_INTERVAL_MS;
    this.shardSpawnCooldownMs = 1200;
    this.powerUpSpawnCooldownMs = 3600;
  }

  public returnToReady(): void {
    this.screen = 'ready';
    this.tiles = buildThreeDeckArena(this.stage);
    this.bots = this.createBots(this.mode, this.stage, 'PLAYER-1', 'PLAYER-2', false);
    this.shards = [];
    this.powerUps = [];
    this.meteors = [];
    this.activeEvent = null;
    this.elapsedMs = 0;
  }

  public update(
    rawDtMs: number,
    p1Input: PlayerInputState = EMPTY_INPUT,
    p2Input: PlayerInputState = EMPTY_INPUT,
  ): void {
    const dtMs = Math.max(0, Math.min(MAX_DT_MS, rawDtMs));
    const dtSec = dtMs / 1000;

    if (this.screen === 'countdown') {
      this.countdownRemainingMs -= dtMs;
      if (this.countdownRemainingMs <= 0) {
        this.screen = 'playing';
        this.spawnSkyShard();
        this.spawnPowerUp();
        return;
      }
      const tick = Math.ceil(this.countdownRemainingMs / COUNTDOWN_STEP_MS);
      if (tick !== this.lastCountdownTick && tick >= 1) {
        this.lastCountdownTick = tick;
        this.emit({ type: 'countdown_tick', value: tick });
      }
      return;
    }

    if (this.screen !== 'playing' && this.screen !== 'attract') return;

    this.elapsedMs += dtMs;
    const isOverdrive = this.screen === 'playing' && this.elapsedMs >= OVERDRIVE_START_MS;
    const scoreMult = isOverdrive ? 2 : 1;

    if (isOverdrive && !this.overdriveAnnounced) {
      this.overdriveAnnounced = true;
      this.emit({
        type: 'callout',
        label: 'CLUTCH OVERDRIVE · 2X SCORE & STORM COLLAPSE',
        colorHex: '#FACC15',
      });
    }

    if (isOverdrive) {
      this.stormCollapseCooldownMs -= dtMs;
      if (this.stormCollapseCooldownMs <= 0) {
        this.stormCollapseCooldownMs = STORM_COLLAPSE_INTERVAL_MS;
        this.triggerStormCollapse();
      }
    }

    const tileCrackMs = getStagePreset(this.stage).crackMs;
    const gravity = this.activeEvent?.kind === 'low_grav' ? LOW_GRAVITY : BASE_GRAVITY;

    this.updateSkyEvents(dtMs);
    this.updateMeteors(dtMs);
    this.updateTiles(dtMs, dtSec, tileCrackMs);

    for (const bot of this.bots) {
      if (!bot.alive) continue;
      let input: PlayerInputState;
      if (bot.isHuman && bot.playerSlot === 1) {
        input = p1Input;
      } else if (bot.isHuman && bot.playerSlot === 2) {
        input = p2Input;
      } else {
        input = computeAiBotInput(bot, this.tiles, this.bots, this.shards);
      }
      this.stepBot(bot, input, dtMs, dtSec, gravity, scoreMult);
    }

    this.resolveBotCollisions(scoreMult);
    this.updateShards(dtMs, scoreMult);
    this.updatePowerUps(dtMs, scoreMult);

    for (const bot of this.bots) {
      if (bot.alive) {
        bot.score += 50 * scoreMult * dtSec;
      }
    }

    const aliveBots = this.bots.filter((b) => b.alive);
    if (this.screen === 'attract') {
      if (aliveBots.length <= 1 || this.elapsedMs >= 32_000) {
        this.enterAttract();
      }
      return;
    }

    const aliveHumans = aliveBots.filter((b) => b.isHuman);
    const shouldEnd =
      aliveBots.length <= 1 || aliveHumans.length === 0 || this.elapsedMs >= ROUND_MAX_MS;

    if (shouldEnd) {
      this.finishRound();
    }
  }

  private updateSkyEvents(dtMs: number): void {
    if (this.activeEvent) {
      this.activeEvent.remainingMs -= dtMs;
      if (this.activeEvent.remainingMs <= 0) {
        this.activeEvent = null;
      }
    }

    if (this.elapsedMs >= this.nextSkyEventAtMs) {
      this.nextSkyEventAtMs += SKY_EVENT_INTERVAL_MS;
      const kinds: SkyEventKind[] = ['meteor', 'low_grav', 'shard_shower'];
      const picked = kinds[Math.floor(this.rng() * kinds.length)];
      this.triggerSkyEvent(picked);
    }
  }

  private triggerStormCollapse(): void {
    const aliveBots = this.bots.filter((b) => b.alive);
    if (aliveBots.length === 0) return;
    const topY = Math.max(...aliveBots.map((b) => b.y));
    const targetDeck = topY > 8 ? 0 : topY > 2.5 ? 1 : 2;
    const outerTiles = this.tiles
      .filter((t) => t.deck === targetDeck && t.state === 'solid' && t.kind === 'normal')
      .sort((a, b) => Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z));
    for (let i = 0; i < Math.min(2, outerTiles.length); i++) {
      outerTiles[i].state = 'cracking';
      outerTiles[i].crackTimerMs = 0;
    }
  }

  private triggerSkyEvent(kind: SkyEventKind): void {
    const label =
      kind === 'meteor'
        ? 'METEOR STRIKE'
        : kind === 'low_grav'
          ? 'LOW-GRAVITY UPDRAFT'
          : 'SHARD SHOWER';

    this.activeEvent = { kind, label, remainingMs: SKY_EVENT_DURATION_MS };
    this.emit({ type: 'sky_event', kind, label });

    if (kind === 'meteor') {
      this.spawnMeteorWave(3);
    } else if (kind === 'shard_shower') {
      for (let i = 0; i < 4; i++) this.spawnSkyShard();
    }
  }

  private spawnMeteorWave(count: number): void {
    const aliveBots = this.bots.filter((b) => b.alive);
    if (aliveBots.length === 0) return;
    const topY = Math.max(...aliveBots.map((b) => b.y));
    const targetDeck = topY > 8 ? 0 : topY > 2.5 ? 1 : 2;
    const candidates = this.tiles.filter(
      (t) =>
        t.deck === targetDeck &&
        t.state === 'solid' &&
        t.kind === 'normal' &&
        !this.meteors.some((m) => m.tileId === t.id),
    );
    for (let i = 0; i < count && candidates.length > 0; i++) {
      const idx = Math.floor(this.rng() * candidates.length);
      const [tile] = candidates.splice(idx, 1);
      const targetY = tile.baseY + HEX_TILE_THICKNESS * 0.5;
      this.meteors.push({
        id: this.nextMeteorId++,
        tileId: tile.id,
        x: tile.x,
        targetY,
        y: targetY + 18,
        z: tile.z,
        warningMs: 0,
        maxWarningMs: METEOR_WARNING_MS,
        impacted: false,
      });
    }
  }

  private updateMeteors(dtMs: number): void {
    for (const m of this.meteors) {
      if (m.impacted) continue;
      m.warningMs += dtMs;
      const ratio = Math.min(1, m.warningMs / m.maxWarningMs);
      m.y = m.targetY + (1 - ratio * ratio) * 18;
      if (m.warningMs >= m.maxWarningMs) {
        m.impacted = true;
        const tile = this.tiles.find((t) => t.id === m.tileId);
        if (tile && tile.kind === 'normal' && tile.state !== 'gone') {
          tile.state = 'falling';
          tile.vy = -4.0;
          tile.rotX = (this.rng() - 0.5) * 3.2;
          tile.rotZ = (this.rng() - 0.5) * 3.2;
        }
        this.emit({ type: 'meteor_impact', x: m.x, y: m.targetY, z: m.z });
      }
    }
    this.meteors = this.meteors.filter((m) => !m.impacted);
  }

  private updateTiles(dtMs: number, dtSec: number, crackLimitMs: number): void {
    for (const t of this.tiles) {
      if (t.state === 'cracking') {
        t.crackTimerMs += dtMs;
        if (t.crackTimerMs >= crackLimitMs) {
          t.state = 'falling';
          t.vy = -1.8;
          t.rotX = (this.rng() - 0.5) * 2.4;
          t.rotZ = (this.rng() - 0.5) * 2.4;
        }
      } else if (t.state === 'falling') {
        t.fallTimerMs += dtMs;
        t.vy += BASE_GRAVITY * 0.55 * dtSec;
        t.y += t.vy * dtSec;
        if (t.fallTimerMs >= TILE_FALL_MAX_MS) {
          t.state = 'gone';
        }
      }
    }
  }

  private stepBot(
    bot: CloudBot,
    input: PlayerInputState,
    dtMs: number,
    dtSec: number,
    gravity: number,
    scoreMult: number,
  ): void {
    bot.squashScale += (1 - bot.squashScale) * Math.min(1, dtSec * 12);

    if (bot.dashCooldownMs > 0) bot.dashCooldownMs = Math.max(0, bot.dashCooldownMs - dtMs);
    if (bot.shieldMs > 0) bot.shieldMs = Math.max(0, bot.shieldMs - dtMs);
    if (bot.turboMs > 0) bot.turboMs = Math.max(0, bot.turboMs - dtMs);
    if (bot.cryoMs > 0) bot.cryoMs = Math.max(0, bot.cryoMs - dtMs);

    if (input.jumpPressed) {
      bot.jumpBufferMs = JUMP_BUFFER_MS;
    } else if (bot.jumpBufferMs > 0) {
      bot.jumpBufferMs = Math.max(0, bot.jumpBufferMs - dtMs);
    }

    let ix = input.moveX;
    let iz = input.moveZ;
    const mag = Math.hypot(ix, iz);
    if (mag > 1) {
      ix /= mag;
      iz /= mag;
    }
    if (mag > 0.1) {
      bot.facingAngle = Math.atan2(ix, iz);
    }

    if (input.dashPressed && bot.dashCooldownMs <= 0) {
      bot.dashTimerMs = DASH_DURATION_MS;
      bot.dashCooldownMs = bot.turboMs > 0 ? DASH_COOLDOWN_MS * 0.55 : DASH_COOLDOWN_MS;
      bot.dashDirX = mag > 0.1 ? ix : Math.sin(bot.facingAngle);
      bot.dashDirZ = mag > 0.1 ? iz : Math.cos(bot.facingAngle);
      bot.vy = Math.max(bot.vy, 2.4);
      bot.squashScale = 1.28;
      this.emit({ type: 'dash', botId: bot.id });
    }

    const activeMoveSpeed = bot.turboMs > 0 ? MOVE_SPEED * TURBO_MULTIPLIER : MOVE_SPEED;
    if (bot.dashTimerMs > 0) {
      bot.dashTimerMs = Math.max(0, bot.dashTimerMs - dtMs);
      bot.vx = bot.dashDirX * DASH_SPEED;
      bot.vz = bot.dashDirZ * DASH_SPEED;
    } else {
      const targetVx = ix * activeMoveSpeed;
      const targetVz = iz * activeMoveSpeed;
      const accel = bot.grounded ? 16 : 9;
      const blend = Math.min(1, accel * dtSec);
      bot.vx += (targetVx - bot.vx) * blend;
      bot.vz += (targetVz - bot.vz) * blend;
    }

    if (bot.grounded) {
      bot.coyoteMs = COYOTE_MS;
    } else if (bot.coyoteMs > 0) {
      bot.coyoteMs = Math.max(0, bot.coyoteMs - dtMs);
    }

    if (bot.jumpBufferMs > 0 && bot.coyoteMs > 0) {
      bot.vy = JUMP_VELOCITY;
      bot.grounded = false;
      bot.coyoteMs = 0;
      bot.jumpBufferMs = 0;
      bot.squashScale = 1.32;
      this.emit({ type: 'jump', botId: bot.id });
    }

    const prevY = bot.y;
    bot.vy += gravity * dtSec;
    bot.x += bot.vx * dtSec;
    bot.z += bot.vz * dtSec;
    bot.y += bot.vy * dtSec;

    const support = findSupportingTile(this.tiles, bot.x, bot.z, prevY);
    if (support) {
      const surfaceY = support.baseY + HEX_TILE_THICKNESS * 0.5;
      bot.shadowY = surfaceY + 0.02;

      if (bot.vy <= 0 && prevY >= surfaceY - 0.35 && bot.y <= surfaceY) {
        const wasAirborne = !bot.grounded;
        const impactVy = bot.vy;
        bot.y = surfaceY;

        if (support.kind === 'bounce') {
          bot.vy = BOUNCE_VELOCITY;
          bot.grounded = false;
          bot.coyoteMs = 0;
          bot.squashScale = 1.42;
          const clutchSave = support.deck >= 1 && impactVy < -6.5;
          bot.score += (clutchSave ? CLUTCH_RECOVERY_POINTS : 35) * scoreMult;
          this.emit({ type: 'bounce', botId: bot.id, x: support.x, y: surfaceY, z: support.z });
          if (clutchSave && bot.isHuman) {
            this.emit({
              type: 'callout',
              label: `CLUTCH RECOVERY · ${bot.name} (+${CLUTCH_RECOVERY_POINTS * scoreMult})`,
              colorHex: '#34D399',
              botId: bot.id,
              x: support.x,
              y: surfaceY + 1.8,
              z: support.z,
            });
          }
        } else {
          bot.vy = 0;
          bot.grounded = true;
          if (wasAirborne) {
            bot.squashScale = 0.76;
            if (impactVy < -6) {
              this.emit({ type: 'land', botId: bot.id, x: bot.x, y: surfaceY, z: bot.z });
            }
          }
          // Cryo Re-Forge: Cryo Lock not only prevents cracks, it REPAIRS cracking tiles back to solid!
          if (bot.cryoMs > 0 && support.state === 'cracking') {
            support.state = 'solid';
            support.crackTimerMs = 0;
            bot.score += REFORGE_POINTS * scoreMult;
            this.emit({ type: 'reforge', botId: bot.id, x: support.x, y: surfaceY, z: support.z });
          } else if (support.state === 'solid' && bot.cryoMs <= 0) {
            support.state = 'cracking';
            support.crackTimerMs = 0;
            bot.tilesDropped += 1;
            bot.score += 10 * scoreMult;
            this.emit({ type: 'tile_crack', deck: support.deck });
          }
        }
      } else if (bot.y > surfaceY + 0.05) {
        bot.grounded = false;
      }
    } else {
      bot.grounded = false;
      bot.shadowY = null;
    }

    if (bot.y < ELIMINATION_Y) {
      bot.alive = false;
      bot.eliminatedAtMs = this.elapsedMs;
      let killerId: string | null = null;
      if (bot.lastBumpedBy && this.elapsedMs - bot.lastBumpedAtMs <= 4000) {
        const killer = this.bots.find((b) => b.id === bot.lastBumpedBy);
        if (killer) {
          killer.knockouts += 1;
          killer.score += KNOCKOUT_POINTS * scoreMult;
          killerId = killer.id;
          if (killer.knockouts >= 2) {
            this.emit({
              type: 'callout',
              label: `${killer.knockouts}X MULTI-KO · ${killer.name}`,
              colorHex: '#FACC15',
              botId: killer.id,
              x: killer.x,
              y: killer.y + 2.4,
              z: killer.z,
            });
          }
        }
      }
      this.emit({ type: 'eliminated', botId: bot.id, name: bot.name, killerId });
    }
  }

  private resolveBotCollisions(scoreMult: number): void {
    const minDist = BOT_RADIUS * 2;
    for (let i = 0; i < this.bots.length; i++) {
      const a = this.bots[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.bots.length; j++) {
        const b = this.bots[j];
        if (!b.alive) continue;
        if (Math.abs(a.y - b.y) > 1.2) continue;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.001 && dist < minDist) {
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minDist - dist) * 0.52;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          const aDashing = a.dashTimerMs > 0;
          const bDashing = b.dashTimerMs > 0;
          if (aDashing && !bDashing) {
            if (b.shieldMs > 0) {
              a.vx = -nx * KNOCKBACK_SPEED * 0.9;
              a.vz = -nz * KNOCKBACK_SPEED * 0.9;
              a.vy = Math.max(a.vy, 4.0);
              a.lastBumpedBy = b.id;
              a.lastBumpedAtMs = this.elapsedMs;
              b.score += SHIELD_PARRY_POINTS * scoreMult;
              this.emit({ type: 'bump', attackerId: b.id, victimId: a.id, reflected: true });
              if (b.isHuman) {
                this.emit({
                  type: 'callout',
                  label: `SHIELD PARRY · ${b.name} (+${SHIELD_PARRY_POINTS * scoreMult})`,
                  colorHex: '#38BDF8',
                  botId: b.id,
                  x: b.x,
                  y: b.y + 2.0,
                  z: b.z,
                });
              }
            } else {
              b.vx = nx * KNOCKBACK_SPEED;
              b.vz = nz * KNOCKBACK_SPEED;
              b.vy = Math.max(b.vy, 4.2);
              b.lastBumpedBy = a.id;
              b.lastBumpedAtMs = this.elapsedMs;
              this.emit({ type: 'bump', attackerId: a.id, victimId: b.id });
            }
          } else if (bDashing && !aDashing) {
            if (a.shieldMs > 0) {
              b.vx = nx * KNOCKBACK_SPEED * 0.9;
              b.vz = nz * KNOCKBACK_SPEED * 0.9;
              b.vy = Math.max(b.vy, 4.0);
              b.lastBumpedBy = a.id;
              b.lastBumpedAtMs = this.elapsedMs;
              a.score += SHIELD_PARRY_POINTS * scoreMult;
              this.emit({ type: 'bump', attackerId: a.id, victimId: b.id, reflected: true });
              if (a.isHuman) {
                this.emit({
                  type: 'callout',
                  label: `SHIELD PARRY · ${a.name} (+${SHIELD_PARRY_POINTS * scoreMult})`,
                  colorHex: '#38BDF8',
                  botId: a.id,
                  x: a.x,
                  y: a.y + 2.0,
                  z: a.z,
                });
              }
            } else {
              a.vx = -nx * KNOCKBACK_SPEED;
              a.vz = -nz * KNOCKBACK_SPEED;
              a.vy = Math.max(a.vy, 4.2);
              a.lastBumpedBy = b.id;
              a.lastBumpedAtMs = this.elapsedMs;
              this.emit({ type: 'bump', attackerId: b.id, victimId: a.id });
            }
          } else {
            a.vx -= nx * 2.2;
            a.vz -= nz * 2.2;
            b.vx += nx * 2.2;
            b.vz += nz * 2.2;
          }
        }
      }
    }
  }

  private updateShards(dtMs: number, scoreMult: number): void {
    for (const s of this.shards) {
      if (s.collected) continue;
      const tile = this.tiles.find((t) => t.id === s.tileId);
      if (!tile || tile.state === 'falling' || tile.state === 'gone') {
        s.collected = true;
      }
    }

    for (const s of this.shards) {
      if (s.collected) continue;
      for (const bot of this.bots) {
        if (!bot.alive) continue;
        const dist = Math.hypot(bot.x - s.x, bot.z - s.z);
        if (dist <= 1.05 && Math.abs(bot.y + 0.6 - s.y) <= 1.5) {
          s.collected = true;
          bot.shardsCollected += 1;
          bot.score += SHARD_POINTS * scoreMult;
          this.emit({ type: 'shard', botId: bot.id, x: s.x, y: s.y, z: s.z });
          break;
        }
      }
    }

    this.shards = this.shards.filter((s) => !s.collected);

    this.shardSpawnCooldownMs -= dtMs;
    if (this.shardSpawnCooldownMs <= 0 && this.shards.length < MAX_ACTIVE_SHARDS) {
      this.spawnSkyShard();
      this.shardSpawnCooldownMs = 3800;
    }
  }

  private updatePowerUps(dtMs: number, scoreMult: number): void {
    for (const p of this.powerUps) {
      if (p.collected) continue;
      const tile = this.tiles.find((t) => t.id === p.tileId);
      if (!tile || tile.state === 'falling' || tile.state === 'gone') {
        p.collected = true;
      }
    }

    for (const p of this.powerUps) {
      if (p.collected) continue;
      for (const bot of this.bots) {
        if (!bot.alive) continue;
        const dist = Math.hypot(bot.x - p.x, bot.z - p.z);
        if (dist <= 1.1 && Math.abs(bot.y + 0.6 - p.y) <= 1.5) {
          p.collected = true;
          bot.score += POWERUP_POINTS * scoreMult;
          if (p.kind === 'shield') {
            bot.shieldMs = SHIELD_DURATION_MS;
          } else if (p.kind === 'turbo') {
            bot.turboMs = TURBO_DURATION_MS;
            bot.dashCooldownMs = 0;
          } else if (p.kind === 'cryo') {
            bot.cryoMs = CRYO_DURATION_MS;
          }
          this.emit({ type: 'powerup', botId: bot.id, kind: p.kind, x: p.x, y: p.y, z: p.z });
          break;
        }
      }
    }

    this.powerUps = this.powerUps.filter((p) => !p.collected);

    this.powerUpSpawnCooldownMs -= dtMs;
    if (this.powerUpSpawnCooldownMs <= 0 && this.powerUps.length < MAX_ACTIVE_POWERUPS) {
      this.spawnPowerUp();
      this.powerUpSpawnCooldownMs = 6800;
    }
  }

  private spawnSkyShard(): void {
    const aliveBots = this.bots.filter((b) => b.alive);
    if (aliveBots.length === 0) return;
    const topY = Math.max(...aliveBots.map((b) => b.y));
    const preferredDeck = topY > 8 ? 0 : topY > 2.5 ? 1 : 2;
    const candidates = this.tiles.filter(
      (t) =>
        t.state === 'solid' &&
        t.kind === 'normal' &&
        t.deck >= preferredDeck &&
        !this.shards.some((s) => s.tileId === t.id) &&
        !this.powerUps.some((p) => p.tileId === t.id),
    );
    if (candidates.length === 0) return;
    const picked = candidates[Math.floor(this.rng() * candidates.length)];
    this.shards.push({
      id: this.nextShardId++,
      deck: picked.deck,
      tileId: picked.id,
      x: picked.x,
      y: picked.baseY + HEX_TILE_THICKNESS * 0.5 + 0.95,
      z: picked.z,
      collected: false,
    });
  }

  private spawnPowerUp(): void {
    const aliveBots = this.bots.filter((b) => b.alive);
    if (aliveBots.length === 0) return;
    const topY = Math.max(...aliveBots.map((b) => b.y));
    const preferredDeck = topY > 8 ? 0 : topY > 2.5 ? 1 : 2;
    const candidates = this.tiles.filter(
      (t) =>
        t.state === 'solid' &&
        t.kind === 'normal' &&
        t.deck >= preferredDeck &&
        !this.shards.some((s) => s.tileId === t.id) &&
        !this.powerUps.some((p) => p.tileId === t.id),
    );
    if (candidates.length === 0) return;
    const picked = candidates[Math.floor(this.rng() * candidates.length)];
    const kinds: PowerUpKind[] = ['shield', 'turbo', 'cryo'];
    const kind = kinds[Math.floor(this.rng() * kinds.length)];
    this.powerUps.push({
      id: this.nextPowerUpId++,
      kind,
      deck: picked.deck,
      tileId: picked.id,
      x: picked.x,
      y: picked.baseY + HEX_TILE_THICKNESS * 0.5 + 1.0,
      z: picked.z,
      collected: false,
    });
  }

  private finishRound(): void {
    this.screen = 'results';

    const aliveBots = this.bots.filter((b) => b.alive);
    if (aliveBots.length === 1) {
      aliveBots[0].score += VICTORY_BONUS;
    } else if (aliveBots.length > 1) {
      const topSurvivor = [...aliveBots].sort((a, b) => b.score - a.score)[0];
      topSurvivor.score += VICTORY_BONUS;
    }

    const sorted = [...this.bots].sort((a, b) => {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      const aTime = a.eliminatedAtMs ?? this.elapsedMs;
      const bTime = b.eliminatedAtMs ?? this.elapsedMs;
      if (Math.abs(bTime - aTime) > 150) return bTime - aTime;
      return b.score - a.score;
    });

    const standings: BotStanding[] = sorted.map((b, idx) => ({
      id: b.id,
      name: b.name,
      isHuman: b.isHuman,
      playerSlot: b.playerSlot,
      colorHex: b.colorHex,
      alive: b.alive,
      placement: idx + 1,
      score: Math.round(b.score),
      survivalSec: Number(((b.eliminatedAtMs ?? this.elapsedMs) / 1000).toFixed(1)),
      shardsCollected: b.shardsCollected,
      knockouts: b.knockouts,
    }));

    const winner = standings[0];
    const bestHuman = standings.find((s) => s.isHuman) ?? standings[0];

    const result: RoundResult = {
      mode: this.mode,
      stage: this.stage,
      seed: this.seed,
      winnerName: winner.name,
      winnerIsHuman: winner.isHuman,
      primaryCallsign: bestHuman.name,
      primaryScore: bestHuman.score,
      primaryPlacement: bestHuman.placement,
      primaryTier: getTierRank(bestHuman.score),
      primarySurvivalSec: bestHuman.survivalSec,
      primaryShards: bestHuman.shardsCollected,
      primaryKnockouts: bestHuman.knockouts,
      standings,
      completedAt: new Date().toISOString(),
    };
    this.lastResult = result;
    this.emit({ type: 'round_end', result });
  }

  public getSnapshot(): ArenaSnapshot {
    return {
      screen: this.screen,
      mode: this.mode,
      stage: this.stage,
      seed: this.seed,
      elapsedMs: Math.min(this.elapsedMs, ROUND_MAX_MS),
      remainingMs: Math.max(0, ROUND_MAX_MS - this.elapsedMs),
      overdrive: this.screen === 'playing' && this.elapsedMs >= OVERDRIVE_START_MS,
      countdownValue: Math.max(0, Math.ceil(this.countdownRemainingMs / COUNTDOWN_STEP_MS)),
      aliveCount: this.bots.filter((b) => b.alive).length,
      activeEvent: this.activeEvent ? { ...this.activeEvent } : null,
      tiles: this.tiles,
      bots: this.bots,
      shards: this.shards,
      powerUps: this.powerUps,
      meteors: this.meteors,
      lastResult: this.lastResult,
    };
  }
}
