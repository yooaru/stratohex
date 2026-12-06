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
  ArenaEvent,
  ArenaSnapshot,
  BotAppearance,
  BotStanding,
  CloudBot,
  GameScreen,
  HatId,
  HexTile,
  PlayMode,
  PlayerInputState,
  RoundResult,
  SkyShard,
  StageId,
  TierRank,
} from './types';

export const ROUND_MAX_MS = 60_000;
const COUNTDOWN_STEP_MS = 600;
const COUNTDOWN_TOTAL_MS = COUNTDOWN_STEP_MS * 3;
const MAX_DT_MS = 50;

const GRAVITY = -28.0;
const MOVE_SPEED = 6.4;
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
const KNOCKOUT_POINTS = 300;
const VICTORY_BONUS = 1500;
const MAX_ACTIVE_SHARDS = 3;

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
  private stage: StageId = 'classic';
  private seed: string;
  private rng: () => number;

  private p1Appearance: BotAppearance = { ...DEFAULT_P1_APPEARANCE };
  private p2Appearance: BotAppearance = { ...DEFAULT_P2_APPEARANCE };

  private countdownRemainingMs = 0;
  private lastCountdownTick = 0;
  private elapsedMs = 0;

  private tiles: HexTile[] = [];
  private bots: CloudBot[] = [];
  private shards: SkyShard[] = [];
  private nextShardId = 1;
  private shardSpawnCooldownMs = 2000;

  private lastResult: RoundResult | null = null;
  private listeners = new Set<EventListener>();

  constructor(initialSeed?: string) {
    this.seed = sanitizeSeed(initialSeed ?? getDailyBoothSeed());
    this.rng = createRng(this.seed);
    this.tiles = buildThreeDeckArena(this.stage);
    this.bots = this.createBots('solo', 'classic', 'PLAYER-1', 'PLAYER-2', false);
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
      hat: HatId;
    }> = [
      {
        id: 'p1',
        name: allAi ? 'STRATOS-AI' : sanitizeName(p1Name, 'PLAYER-1'),
        isHuman: !allAi,
        slot: allAi ? null : 1,
        color: this.p1Appearance.colorHex,
        accent: this.p1Appearance.accentHex,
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
        hat: hasP2Human ? this.p2Appearance.hat : 'antenna',
      },
      {
        id: 'bot3',
        name: 'APEX-BOT',
        isHuman: false,
        slot: null,
        color: '#FB7185',
        accent: '#FFE4E6',
        hat: 'cat_ears',
      },
      {
        id: 'bot4',
        name: 'VOLT-BOT',
        isHuman: false,
        slot: null,
        color: '#34D399',
        accent: '#D1FAE5',
        hat: 'halo',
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
    this.nextShardId = 1;
    this.shardSpawnCooldownMs = 1400;
    this.elapsedMs = 0;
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
    this.elapsedMs = 0;
    this.shardSpawnCooldownMs = 1200;
  }

  public returnToReady(): void {
    this.screen = 'ready';
    this.tiles = buildThreeDeckArena(this.stage);
    this.bots = this.createBots(this.mode, this.stage, 'PLAYER-1', 'PLAYER-2', false);
    this.shards = [];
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
    const tileCrackMs = getStagePreset(this.stage).crackMs;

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
      this.stepBot(bot, input, dtMs, dtSec);
    }

    this.resolveBotCollisions();
    this.updateShards(dtMs);

    for (const bot of this.bots) {
      if (bot.alive) {
        bot.score += 50 * dtSec;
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
        t.vy += GRAVITY * 0.55 * dtSec;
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
  ): void {
    bot.squashScale += (1 - bot.squashScale) * Math.min(1, dtSec * 12);

    if (bot.dashCooldownMs > 0) {
      bot.dashCooldownMs = Math.max(0, bot.dashCooldownMs - dtMs);
    }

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
      bot.dashCooldownMs = DASH_COOLDOWN_MS;
      bot.dashDirX = mag > 0.1 ? ix : Math.sin(bot.facingAngle);
      bot.dashDirZ = mag > 0.1 ? iz : Math.cos(bot.facingAngle);
      bot.vy = Math.max(bot.vy, 2.4);
      bot.squashScale = 1.28;
      this.emit({ type: 'dash', botId: bot.id });
    }

    if (bot.dashTimerMs > 0) {
      bot.dashTimerMs = Math.max(0, bot.dashTimerMs - dtMs);
      bot.vx = bot.dashDirX * DASH_SPEED;
      bot.vz = bot.dashDirZ * DASH_SPEED;
    } else {
      const targetVx = ix * MOVE_SPEED;
      const targetVz = iz * MOVE_SPEED;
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
    bot.vy += GRAVITY * dtSec;
    bot.x += bot.vx * dtSec;
    bot.z += bot.vz * dtSec;
    bot.y += bot.vy * dtSec;

    const support = findSupportingTile(this.tiles, bot.x, bot.z, prevY);
    if (support) {
      const surfaceY = support.baseY + HEX_TILE_THICKNESS * 0.5;
      bot.shadowY = surfaceY + 0.02;

      if (bot.vy <= 0 && prevY >= surfaceY - 0.35 && bot.y <= surfaceY) {
        const wasAirborne = !bot.grounded;
        bot.y = surfaceY;

        if (support.kind === 'bounce') {
          // Reusable Bounce Pad launches player up 1 full deck!
          bot.vy = BOUNCE_VELOCITY;
          bot.grounded = false;
          bot.coyoteMs = 0;
          bot.squashScale = 1.42;
          bot.score += 35;
          this.emit({ type: 'bounce', botId: bot.id, x: support.x, y: surfaceY, z: support.z });
        } else {
          bot.vy = 0;
          bot.grounded = true;
          if (wasAirborne) bot.squashScale = 0.76;
          if (support.state === 'solid') {
            support.state = 'cracking';
            support.crackTimerMs = 0;
            bot.tilesDropped += 1;
            bot.score += 10;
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
          killer.score += KNOCKOUT_POINTS;
          killerId = killer.id;
        }
      }
      this.emit({ type: 'eliminated', botId: bot.id, name: bot.name, killerId });
    }
  }

  private resolveBotCollisions(): void {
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
            b.vx = nx * KNOCKBACK_SPEED;
            b.vz = nz * KNOCKBACK_SPEED;
            b.vy = Math.max(b.vy, 4.2);
            b.lastBumpedBy = a.id;
            b.lastBumpedAtMs = this.elapsedMs;
            this.emit({ type: 'bump', attackerId: a.id, victimId: b.id });
          } else if (bDashing && !aDashing) {
            a.vx = -nx * KNOCKBACK_SPEED;
            a.vz = -nz * KNOCKBACK_SPEED;
            a.vy = Math.max(a.vy, 4.2);
            a.lastBumpedBy = b.id;
            a.lastBumpedAtMs = this.elapsedMs;
            this.emit({ type: 'bump', attackerId: b.id, victimId: a.id });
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

  private updateShards(dtMs: number): void {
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
          bot.score += SHARD_POINTS;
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
        !this.shards.some((s) => s.tileId === t.id),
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
      countdownValue: Math.max(0, Math.ceil(this.countdownRemainingMs / COUNTDOWN_STEP_MS)),
      aliveCount: this.bots.filter((b) => b.alive).length,
      tiles: this.tiles,
      bots: this.bots,
      shards: this.shards,
      lastResult: this.lastResult,
    };
  }
}
