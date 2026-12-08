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
import type { StageId } from '../src/engine/types';

describe('hexGrid architectural stages & rng', () => {
  it('generates 3 stacked decks of 61 hex tiles each (183 total) for classic stage', () => {
    const tiles = buildThreeDeckArena('classic');
    expect(HEX_GRID_RADIUS).toBe(4);
    expect(tiles.length).toBe(183);
    expect(tiles.filter((t) => t.deck === 0).length).toBe(61);
    expect(tiles.filter((t) => t.deck === 1).length).toBe(61);
    expect(tiles.filter((t) => t.deck === 2).length).toBe(61);
  });

  it('generates hollow diamond vortex stage without center tiles', () => {
    const tiles = buildThreeDeckArena('ring');
    expect(tiles.length).toBeLessThan(183);
    expect(tiles.find((t) => t.q === 0 && t.r === 0)).toBeUndefined();
  });

  it('generates non-round tri-wing updraft stage with bounce pads on lower decks', () => {
    const tiles = buildThreeDeckArena('bounce');
    const pads = tiles.filter((t) => t.kind === 'bounce');
    expect(tiles.length).toBeLessThan(183);
    expect(pads.length).toBeGreaterThanOrEqual(6);
    expect(pads.some((t) => t.deck === 1)).toBe(true);
    expect(pads.some((t) => t.deck === 2)).toBe(true);
  });

  it('generates distinct architectural shapes for crossfire, bridges, and hourglass', () => {
    const cross = buildThreeDeckArena('crossfire');
    const bridges = buildThreeDeckArena('bridges');
    const hourglass = buildThreeDeckArena('hourglass');
    // Nexus Cross morphs silhouette between decks (+ on L1, X on L2, diamond on L3)
    expect(cross.filter((t) => t.deck === 0).length).not.toBe(cross.filter((t) => t.deck === 2).length);
    // Split Citadel has an open central chasm on Deck 0
    expect(bridges.find((t) => t.deck === 0 && t.q === 0 && t.r === 0)).toBeUndefined();
    // Mid Choke Hourglass narrows at r=0 compared to r=3
    const midCount = hourglass.filter((t) => t.deck === 0 && t.r === 0).length;
    const southCount = hourglass.filter((t) => t.deck === 0 && t.r === 3).length;
    expect(midCount).toBeLessThan(southCount);
  });

  it('guarantees all 4 spawn positions land on solid tiles across all 6 stages', () => {
    const stages: StageId[] = ['crossfire', 'bounce', 'bridges', 'ring', 'hourglass', 'classic'];
    for (const stage of stages) {
      const tiles = buildThreeDeckArena(stage);
      const spawns = getSpawnPositions(stage);
      expect(spawns.length).toBe(4);
      for (const sp of spawns) {
        const support = findSupportingTile(tiles, sp.x, sp.z, sp.y + 0.1);
        expect(support?.deck).toBe(0);
      }
    }
  });

  it('finds supporting tile under a bot and ignores falling/gone tiles', () => {
    const tiles = buildThreeDeckArena('classic');
    const centerTop = tiles.find((t) => t.deck === 0 && t.q === 0 && t.r === 0)!;
    const hit = findSupportingTile(tiles, centerTop.x, centerTop.z, DECK_HEIGHTS[0] + 0.1);
    expect(hit?.id).toBe(centerTop.id);

    centerTop.state = 'falling';
    const nextHit = findSupportingTile(tiles, centerTop.x, centerTop.z, DECK_HEIGHTS[0] + 0.1);
    expect(nextHit?.deck).toBe(1);
    expect(getNeighborSolidCount(tiles, tiles.find((t) => t.deck === 1 && t.q === 0 && t.r === 0)!)).toBe(6);
  });

  it('provides deterministic seeded RNG and daily seed sanitization', () => {
    const a = createRng('C9-20261206');
    const b = createRng('C9-20261206');
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(getDailyBoothSeed(new Date('2026-12-06T08:00:00Z'))).toBe('C9-20261206');
    expect(sanitizeSeed('  c9-hex! ', new Date('2026-12-06T08:00:00Z'))).toBe('C9-HEX');
  });
});
