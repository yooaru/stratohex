import { describe, expect, it } from 'vitest';
import {
  DECK_HEIGHTS,
  HEX_GRID_RADIUS,
  buildThreeDeckArena,
  findSupportingTile,
  getNeighborSolidCount,
  getSpawnPositions,
} from '../src/engine/hexGrid';
import { createRng, getDailyBoothSeed, sanitizeSeed } from '../src/engine/rng';

describe('hexGrid & rng', () => {
  it('generates 3 stacked decks of 61 hex tiles each (183 total)', () => {
    const tiles = buildThreeDeckArena();
    expect(HEX_GRID_RADIUS).toBe(4);
    expect(tiles.length).toBe(183);
    expect(tiles.filter((t) => t.deck === 0).length).toBe(61);
    expect(tiles.filter((t) => t.deck === 1).length).toBe(61);
    expect(tiles.filter((t) => t.deck === 2).length).toBe(61);
    expect(tiles.find((t) => t.deck === 0)?.baseY).toBe(DECK_HEIGHTS[0]);
    expect(tiles.find((t) => t.deck === 1)?.baseY).toBe(DECK_HEIGHTS[1]);
    expect(tiles.find((t) => t.deck === 2)?.baseY).toBe(DECK_HEIGHTS[2]);
  });

  it('finds the exact supporting tile under a bot and ignores falling/gone tiles', () => {
    const tiles = buildThreeDeckArena();
    const centerTop = tiles.find((t) => t.deck === 0 && t.q === 0 && t.r === 0)!;
    const hit = findSupportingTile(tiles, centerTop.x, centerTop.z, DECK_HEIGHTS[0] + 0.1);
    expect(hit?.id).toBe(centerTop.id);

    centerTop.state = 'falling';
    const nextHit = findSupportingTile(tiles, centerTop.x, centerTop.z, DECK_HEIGHTS[0] + 0.1);
    expect(nextHit?.deck).toBe(1);
  });

  it('counts solid adjacent hex neighbors accurately', () => {
    const tiles = buildThreeDeckArena();
    const centerTop = tiles.find((t) => t.deck === 0 && t.q === 0 && t.r === 0)!;
    expect(getNeighborSolidCount(tiles, centerTop)).toBe(6);
  });

  it('returns 4 symmetrical spawn positions on the top deck', () => {
    const spawns = getSpawnPositions();
    expect(spawns.length).toBe(4);
    for (const s of spawns) {
      expect(s.y).toBeGreaterThan(DECK_HEIGHTS[0]);
    }
  });

  it('provides deterministic seeded RNG and daily seed sanitization', () => {
    const a = createRng('C9-20261206');
    const b = createRng('C9-20261206');
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(getDailyBoothSeed(new Date('2026-12-06T08:00:00Z'))).toBe('C9-20261206');
    expect(sanitizeSeed('  c9-hex! ', new Date('2026-12-06T08:00:00Z'))).toBe('C9-HEX');
  });
});
