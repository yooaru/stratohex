import { DECK_HEIGHTS, findSupportingTile, getNeighborSolidCount } from './hexGrid';
import type { CloudBot, HexTile, PlayerInputState, SkyShard } from './types';

function getNearestDeckIndex(y: number): number {
  let bestDeck = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < DECK_HEIGHTS.length; i++) {
    const diff = Math.abs(y - DECK_HEIGHTS[i]);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestDeck = i;
    }
  }
  return bestDeck;
}

export function computeAiBotInput(
  bot: CloudBot,
  tiles: readonly HexTile[],
  bots: readonly CloudBot[],
  shards: readonly SkyShard[],
): PlayerInputState {
  if (!bot.alive) {
    return { moveX: 0, moveZ: 0, jumpPressed: false, dashPressed: false };
  }

  const deck = getNearestDeckIndex(bot.y);
  const currentTile = findSupportingTile(tiles, bot.x, bot.z, bot.y);

  let bestTile: HexTile | null = null;
  let bestScore = -Infinity;

  for (const t of tiles) {
    if (t.deck !== deck || t.state !== 'solid') continue;
    const dist = Math.hypot(t.x - bot.x, t.z - bot.z);
    const neighbors = getNeighborSolidCount(tiles, t);

    // Avoid crowding right on top of another live bot
    let crowdPenalty = 0;
    for (const other of bots) {
      if (other.id === bot.id || !other.alive) continue;
      if (Math.abs(other.y - bot.y) > 2.2) continue;
      const od = Math.hypot(other.x - t.x, other.z - t.z);
      if (od < 2.1) crowdPenalty += (2.1 - od) * 1.4;
    }

    // Bonus for active shard on this tile
    let shardBonus = 0;
    for (const s of shards) {
      if (!s.collected && s.tileId === t.id) {
        shardBonus = 3.2;
        break;
      }
    }

    const score = neighbors * 1.45 - dist * 0.85 - crowdPenalty + shardBonus;
    if (score > bestScore) {
      bestScore = score;
      bestTile = t;
    }
  }

  // Fallback: look on next deck down if current deck has no solid tiles left
  if (!bestTile && deck < DECK_HEIGHTS.length - 1) {
    for (const t of tiles) {
      if (t.deck !== deck + 1 || t.state !== 'solid') continue;
      const dist = Math.hypot(t.x - bot.x, t.z - bot.z);
      const score = -dist;
      if (score > bestScore) {
        bestScore = score;
        bestTile = t;
      }
    }
  }

  if (!bestTile) {
    return { moveX: 0, moveZ: 0, jumpPressed: false, dashPressed: false };
  }

  const dx = bestTile.x - bot.x;
  const dz = bestTile.z - bot.z;
  const dist = Math.hypot(dx, dz);
  const moveX = dist > 0.25 ? dx / dist : 0;
  const moveZ = dist > 0.25 ? dz / dist : 0;

  // Check if there is a gap right in front of the bot
  const aheadX = bot.x + moveX * 1.35;
  const aheadZ = bot.z + moveZ * 1.35;
  const aheadTile = findSupportingTile(tiles, aheadX, aheadZ, bot.y);
  const aheadUnsafe = !aheadTile || aheadTile.deck !== deck;

  const currentCrackingUrgent =
    currentTile !== null && currentTile.state === 'cracking' && currentTile.crackTimerMs > 280;

  const jumpPressed = bot.grounded && (currentCrackingUrgent || (aheadUnsafe && dist > 1.7));
  const dashPressed =
    !bot.grounded &&
    bot.dashCooldownMs <= 0 &&
    bot.vy < 1.5 &&
    dist > 2.2 &&
    dist < 5.5 &&
    aheadUnsafe;

  return { moveX, moveZ, jumpPressed, dashPressed };
}
