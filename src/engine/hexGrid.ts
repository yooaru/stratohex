import type { HexTile, StageId, TileKind } from './types';

export const HEX_GRID_RADIUS = 4;
export const HEX_OUTER_RADIUS = 1.05;
export const HEX_SPACING = 1.08;
export const HEX_TILE_THICKNESS = 0.38;
export const HEX_HIT_RADIUS = 1.12;

export const DECK_HEIGHTS = [11.0, 5.5, 0.0] as const;
export const DECK_NAMES = ['ORBIT', 'STRATO', 'CLOUD'] as const;
export const DECK_COLORS = ['#00AEEF', '#6366F1', '#F59E0B'] as const;

const SQRT3 = Math.sqrt(3);

const AXIAL_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

export function hexDist(q: number, r: number): number {
  return (Math.abs(q) + Math.abs(q + r) + Math.abs(r)) / 2;
}

export function axialToWorld(q: number, r: number): { x: number; z: number } {
  const x = HEX_SPACING * SQRT3 * (q + r / 2);
  const z = HEX_SPACING * 1.5 * r;
  return { x, z };
}

function includeTileForStage(stage: StageId, q: number, r: number): boolean {
  const dist = hexDist(q, r);
  switch (stage) {
    case 'classic':
    case 'bounce':
      return true;
    case 'ring':
      // Hollow center void (dist <= 1 removed) leaving an exciting 3-ring donut
      return dist >= 2;
    case 'bridges': {
      // Two side islands connected by a central 3-tile bridge along r = 0
      if (Math.abs(r) <= 1 && Math.abs(q) <= 1) {
        return r === 0;
      }
      // Keep left & right islands (world x away from 0)
      const { x } = axialToWorld(q, r);
      return Math.abs(x) >= 2.0 || r === 0;
    }
  }
}

function getTileKindForStage(stage: StageId, deck: number, q: number, r: number): TileKind {
  if (stage !== 'bounce' || deck === 0) return 'normal';
  // Place 4 symmetric Bounce Pads on Decks 1 and 2 so falling players can launch back UP!
  if (
    (q === 2 && r === 0) ||
    (q === -2 && r === 0) ||
    (q === 0 && r === 2) ||
    (q === 0 && r === -2)
  ) {
    return 'bounce';
  }
  return 'normal';
}

export function buildThreeDeckArena(stage: StageId = 'classic'): HexTile[] {
  const tiles: HexTile[] = [];
  let id = 1;
  for (let deck = 0; deck < DECK_HEIGHTS.length; deck++) {
    const baseY = DECK_HEIGHTS[deck];
    for (let q = -HEX_GRID_RADIUS; q <= HEX_GRID_RADIUS; q++) {
      const r1 = Math.max(-HEX_GRID_RADIUS, -q - HEX_GRID_RADIUS);
      const r2 = Math.min(HEX_GRID_RADIUS, -q + HEX_GRID_RADIUS);
      for (let r = r1; r <= r2; r++) {
        if (!includeTileForStage(stage, q, r)) continue;
        const { x, z } = axialToWorld(q, r);
        tiles.push({
          id: id++,
          deck,
          q,
          r,
          kind: getTileKindForStage(stage, deck, q, r),
          x,
          baseY,
          y: baseY,
          z,
          vy: 0,
          rotX: 0,
          rotZ: 0,
          state: 'solid',
          crackTimerMs: 0,
          fallTimerMs: 0,
        });
      }
    }
  }
  return tiles;
}

export function isStandable(tile: HexTile): boolean {
  return tile.state === 'solid' || tile.state === 'cracking';
}

export function findSupportingTile(
  tiles: readonly HexTile[],
  x: number,
  z: number,
  feetY: number,
): HexTile | null {
  let best: HexTile | null = null;
  let bestDistSq = Infinity;
  const maxSurfaceY = feetY + 0.35;

  for (const t of tiles) {
    if (!isStandable(t)) continue;
    const topY = t.baseY + HEX_TILE_THICKNESS * 0.5;
    if (topY > maxSurfaceY) continue;
    const dx = x - t.x;
    const dz = z - t.z;
    const distSq = dx * dx + dz * dz;
    if (distSq <= HEX_HIT_RADIUS * HEX_HIT_RADIUS) {
      if (
        !best ||
        topY > best.baseY + HEX_TILE_THICKNESS * 0.5 + 0.1 ||
        (Math.abs(topY - (best.baseY + HEX_TILE_THICKNESS * 0.5)) < 0.1 && distSq < bestDistSq)
      ) {
        best = t;
        bestDistSq = distSq;
      }
    }
  }
  return best;
}

export function getNeighborSolidCount(tiles: readonly HexTile[], tile: HexTile): number {
  let count = 0;
  for (const [dq, dr] of AXIAL_DIRS) {
    const nq = tile.q + dq;
    const nr = tile.r + dr;
    for (const candidate of tiles) {
      if (
        candidate.deck === tile.deck &&
        candidate.q === nq &&
        candidate.r === nr &&
        candidate.state === 'solid'
      ) {
        count += 1;
        break;
      }
    }
  }
  return count;
}

export function getSpawnPositions(
  stage: StageId = 'classic',
): Array<{ x: number; y: number; z: number; facing: number }> {
  const coords: Array<[number, number]> =
    stage === 'ring'
      ? [
          [-3, 1],
          [3, -1],
          [1, 2],
          [-1, -2],
        ]
      : stage === 'bridges'
        ? [
            [-3, 1],
            [3, -1],
            [-2, -1],
            [2, 1],
          ]
        : [
            [-2, 1],
            [2, -1],
            [1, 1],
            [-1, -1],
          ];
  const spawnY = DECK_HEIGHTS[0] + HEX_TILE_THICKNESS * 0.5 + 0.05;
  return coords.map(([q, r]) => {
    const { x, z } = axialToWorld(q, r);
    const facing = Math.atan2(-x, -z);
    return { x, y: spawnY, z, facing };
  });
}
