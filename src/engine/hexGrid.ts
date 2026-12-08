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

function getScanRadiusForStage(stage: StageId): number {
  return stage === 'classic' ? HEX_GRID_RADIUS : 5;
}

function includeTileForStage(stage: StageId, deck: number, q: number, r: number): boolean {
  const dist = hexDist(q, r);
  const s = -q - r;
  const { x, z } = axialToWorld(q, r);

  switch (stage) {
    case 'classic':
      return dist <= HEX_GRID_RADIUS;

    case 'crossfire': {
      // Multi-architecture 3-deck stadium:
      // Deck 0 = sharp 4-lane '+' Crossway, Deck 1 = rotated 'X' Starway, Deck 2 = Fortified Diamond!
      if (deck === 0) {
        if (dist <= 1) return true;
        const ewLane = Math.abs(r) <= 1 && Math.abs(x) <= 7.8;
        const nsLane = Math.abs(x) <= 2.0 && Math.abs(r) <= 4;
        return ewLane || nsLane;
      }
      if (deck === 1) {
        if (dist <= 1) return true;
        return (Math.abs(q) <= 1 || Math.abs(s) <= 1) && dist <= 4;
      }
      // Deck 2: crisp fortified diamond sanctuary
      return Math.abs(x) / 8.0 + Math.abs(z) / 7.2 <= 1.02;
    }

    case 'bridges': {
      // Twin rectangular fortress bastions + dual tactical sky-bridges (with central void!)
      const inBastion = Math.abs(x) >= 3.2 && Math.abs(x) <= 8.2 && Math.abs(z) <= 5.2;
      if (inBastion) return true;
      if (deck === 1) {
        // Middle deck narrows to 1 center clash bridge
        return r === 0 && Math.abs(x) <= 4.0;
      }
      // Top & bottom decks have twin north/south flanking bridges
      return (r === -2 || r === 2) && Math.abs(x) <= 4.0;
    }

    case 'bounce': {
      // 3-Wing Aerospace Cloud-Turbine (120-degree Y-shaped propeller — distinctly non-round!)
      if (dist <= 1) return true;
      const arm1 = q > 0 && s < 0 && Math.abs(r) <= 1 && dist <= 4;
      const arm2 = r > 0 && q < 0 && Math.abs(s) <= 1 && dist <= 4;
      const arm3 = s > 0 && r < 0 && Math.abs(q) <= 1 && dist <= 4;
      return arm1 || arm2 || arm3;
    }

    case 'ring': {
      // Sharp Hollow Diamond / Rhombus Caldera (NOT a round circle!)
      const outer = Math.abs(x) / 8.9 + Math.abs(z) / 7.9 <= 1.04;
      const inner = Math.abs(x) / 3.4 + Math.abs(z) / 3.0 >= 1.0;
      return outer && inner;
    }

    case 'hourglass': {
      // Tactical Mid-Choke Hourglass: wide North & South arenas funneling into a razor-thin mid bridge
      return Math.abs(z) <= 6.8 && Math.abs(x) <= 1.95 + Math.abs(z) * 0.92;
    }
  }
}

function getTileKindForStage(stage: StageId, deck: number, q: number, r: number): TileKind {
  if (deck === 0) return 'normal';

  if (stage === 'bounce') {
    // 6 Repulsor Pads per lower deck (wing tips + inner transitions)
    if (
      (q === 4 && r === 0) ||
      (q === -4 && r === 4) ||
      (q === 0 && r === -4) ||
      (q === 2 && r === 0) ||
      (q === -2 && r === 2) ||
      (q === 0 && r === -2)
    ) {
      return 'bounce';
    }
  } else if (stage === 'crossfire') {
    // Diagonal wing tips on Deck 1 & diamond vertices on Deck 2
    if (
      deck === 1 &&
      ((q === 0 && r === -4) || (q === 0 && r === 4) || (q === -4 && r === 4) || (q === 4 && r === -4))
    ) {
      return 'bounce';
    }
    if (
      deck === 2 &&
      ((q === -3 && r === 0) || (q === 3 && r === 0) || (q === 1 && r === -3) || (q === -1 && r === 3))
    ) {
      return 'bounce';
    }
  } else if (stage === 'hourglass') {
    // Mid-choke recovery pads on lower decks
    if ((q === -1 && r === 0) || (q === 1 && r === 0)) {
      return 'bounce';
    }
  } else if (stage === 'bridges' && deck === 2) {
    if ((q === -3 && r === 0) || (q === 3 && r === 0)) {
      return 'bounce';
    }
  }

  return 'normal';
}

export function buildThreeDeckArena(stage: StageId = 'crossfire'): HexTile[] {
  const tiles: HexTile[] = [];
  const scanR = getScanRadiusForStage(stage);
  let id = 1;
  for (let deck = 0; deck < DECK_HEIGHTS.length; deck++) {
    const baseY = DECK_HEIGHTS[deck];
    for (let q = -scanR; q <= scanR; q++) {
      const r1 = Math.max(-scanR, -q - scanR);
      const r2 = Math.min(scanR, -q + scanR);
      for (let r = r1; r <= r2; r++) {
        if (!includeTileForStage(stage, deck, q, r)) continue;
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
  stage: StageId = 'crossfire',
): Array<{ x: number; y: number; z: number; facing: number }> {
  let coords: Array<[number, number]>;
  switch (stage) {
    case 'crossfire':
      coords = [
        [-3, 0],
        [3, 0],
        [1, -3],
        [-1, 3],
      ];
      break;
    case 'bridges':
      coords = [
        [-3, 1],
        [3, -1],
        [-2, -1],
        [2, 1],
      ];
      break;
    case 'bounce':
      coords = [
        [2, 0],
        [-2, 2],
        [0, -2],
        [0, 0],
      ];
      break;
    case 'ring':
      coords = [
        [-3, 1],
        [3, -1],
        [1, -3],
        [-1, 3],
      ];
      break;
    case 'hourglass':
      coords = [
        [-1, -3],
        [3, -3],
        [-3, 3],
        [1, 3],
      ];
      break;
    case 'classic':
    default:
      coords = [
        [-2, 1],
        [2, -1],
        [1, 1],
        [-1, -1],
      ];
      break;
  }

  const spawnY = DECK_HEIGHTS[0] + HEX_TILE_THICKNESS * 0.5 + 0.05;
  return coords.map(([q, r]) => {
    const { x, z } = axialToWorld(q, r);
    const facing = Math.atan2(-x, -z);
    return { x, y: spawnY, z, facing };
  });
}
