import type { HexTile } from './types';

export const HEX_GRID_RADIUS = 4;
export const HEX_OUTER_RADIUS = 1.05;
export const HEX_SPACING = 1.08; // Slight visual separation between beveled hexes
export const HEX_TILE_THICKNESS = 0.38;
export const HEX_HIT_RADIUS = 1.12; // Slightly generous foot forgiveness for crisp Fall-Guys feel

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

export function axialToWorld(q: number, r: number): { x: number; z: number } {
  // Pointy-top hex layout
  const x = HEX_SPACING * SQRT3 * (q + r / 2);
  const z = HEX_SPACING * 1.5 * r;
  return { x, z };
}

export function buildThreeDeckArena(): HexTile[] {
  const tiles: HexTile[] = [];
  let id = 1;
  for (let deck = 0; deck < DECK_HEIGHTS.length; deck++) {
    const baseY = DECK_HEIGHTS[deck];
    for (let q = -HEX_GRID_RADIUS; q <= HEX_GRID_RADIUS; q++) {
      const r1 = Math.max(-HEX_GRID_RADIUS, -q - HEX_GRID_RADIUS);
      const r2 = Math.min(HEX_GRID_RADIUS, -q + HEX_GRID_RADIUS);
      for (let r = r1; r <= r2; r++) {
        const { x, z } = axialToWorld(q, r);
        tiles.push({
          id: id++,
          deck,
          q,
          r,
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

/**
 * Returns the highest standable tile directly underneath (x, z) whose top surface
 * is at or below `feetY + 0.35`.
 */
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
      if (!best || topY > best.baseY + HEX_TILE_THICKNESS * 0.5 + 0.1 || (Math.abs(topY - (best.baseY + HEX_TILE_THICKNESS * 0.5)) < 0.1 && distSq < bestDistSq)) {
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
      if (candidate.deck === tile.deck && candidate.q === nq && candidate.r === nr && candidate.state === 'solid') {
        count += 1;
        break;
      }
    }
  }
  return count;
}

export function getSpawnPositions(): Array<{ x: number; y: number; z: number; facing: number }> {
  const coords: Array<[number, number]> = [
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
