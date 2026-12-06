import { describe, expect, it } from 'vitest';
import { BoothLeaderboard } from '../src/booth/leaderboard';
import type { RoundResult } from '../src/engine/types';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  key(i: number) {
    return Array.from(this.map.keys())[i] ?? null;
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
}

describe('BoothLeaderboard', () => {
  it('seeds 5 pro benchmarks sorted descending', () => {
    const lb = new BoothLeaderboard(new MemoryStorage());
    const entries = lb.getEntries();
    expect(entries.length).toBe(5);
    expect(entries[0].score).toBeGreaterThan(entries[1].score);
  });

  it('records player result and persists across instances', () => {
    const storage = new MemoryStorage();
    const lb = new BoothLeaderboard(storage);
    const result: RoundResult = {
      mode: 'solo',
      stage: 'classic',
      seed: 'C9-20261206',
      winnerName: 'YOOARU',
      winnerIsHuman: true,
      primaryCallsign: 'YOOARU',
      primaryScore: 6200,
      primaryPlacement: 1,
      primaryTier: 'ALL-STAR',
      primarySurvivalSec: 44.2,
      primaryShards: 3,
      primaryKnockouts: 2,
      standings: [],
      completedAt: '2026-12-06T08:30:00Z',
    };
    const { rank } = lb.recordRound(result);
    expect(rank).toBeLessThanOrEqual(2);

    const lb2 = new BoothLeaderboard(storage);
    expect(lb2.getEntries().some((e) => e.callsign === 'YOOARU' && e.score === 6200)).toBe(true);
  });
});
