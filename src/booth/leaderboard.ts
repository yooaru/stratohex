import type { RoundResult, TierRank } from '../engine/types';

export interface LeaderboardEntry {
  id: string;
  callsign: string;
  score: number;
  tier: TierRank;
  placement: number;
  survivalSec: number;
  isBenchmark: boolean;
  completedAt: string;
}

const STORAGE_KEY = 'clouddrop3d_booth_leaderboard_v1';
const MAX_ENTRIES = 25;

const PRO_BENCHMARKS: LeaderboardEntry[] = [
  {
    id: 'bench-1',
    callsign: 'STRATOS-9',
    score: 7150,
    tier: 'SKY KING',
    placement: 1,
    survivalSec: 52.4,
    isBenchmark: true,
    completedAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'bench-2',
    callsign: 'NOVA-C9',
    score: 5620,
    tier: 'ALL-STAR',
    placement: 1,
    survivalSec: 44.1,
    isBenchmark: true,
    completedAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'bench-3',
    callsign: 'HEX-DRIFT',
    score: 4380,
    tier: 'PRO',
    placement: 1,
    survivalSec: 36.8,
    isBenchmark: true,
    completedAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'bench-4',
    callsign: 'VOLT-K9',
    score: 3120,
    tier: 'CHALLENGER',
    placement: 2,
    survivalSec: 29.5,
    isBenchmark: true,
    completedAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'bench-5',
    callsign: 'CLOUD-01',
    score: 1940,
    tier: 'ROOKIE',
    placement: 3,
    survivalSec: 21.0,
    isBenchmark: true,
    completedAt: '2026-12-01T00:00:00Z',
  },
];

function sortEntries(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.survivalSec - a.survivalSec;
  });
}

export class BoothLeaderboard {
  private entries: LeaderboardEntry[];
  private storage: Storage | null;

  constructor(storage?: Storage | null) {
    this.storage = storage !== undefined ? storage : this.resolveBrowserStorage();
    this.entries = this.load();
  }

  private resolveBrowserStorage(): Storage | null {
    try {
      return typeof window !== 'undefined' ? window.localStorage : null;
    } catch {
      return null;
    }
  }

  private load(): LeaderboardEntry[] {
    try {
      const raw = this.storage?.getItem(STORAGE_KEY);
      if (!raw) return sortEntries(PRO_BENCHMARKS);
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) return sortEntries(PRO_BENCHMARKS);
      const valid = parsed.filter(
        (x): x is LeaderboardEntry =>
          x &&
          typeof x.id === 'string' &&
          typeof x.callsign === 'string' &&
          typeof x.score === 'number',
      );
      return valid.length > 0 ? sortEntries(valid).slice(0, MAX_ENTRIES) : sortEntries(PRO_BENCHMARKS);
    } catch {
      return sortEntries(PRO_BENCHMARKS);
    }
  }

  private save(): void {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.entries));
    } catch {
      // In-memory fallback
    }
  }

  public getEntries(limit?: number): LeaderboardEntry[] {
    return limit ? this.entries.slice(0, limit) : [...this.entries];
  }

  public recordRound(result: RoundResult): { entry: LeaderboardEntry; rank: number } {
    const entry: LeaderboardEntry = {
      id: `run-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      callsign: result.primaryCallsign,
      score: result.primaryScore,
      tier: result.primaryTier,
      placement: result.primaryPlacement,
      survivalSec: result.primarySurvivalSec,
      isBenchmark: false,
      completedAt: result.completedAt,
    };
    this.entries = sortEntries([...this.entries, entry]).slice(0, MAX_ENTRIES);
    this.save();
    const idx = this.entries.findIndex((e) => e.id === entry.id);
    return { entry, rank: idx === -1 ? this.entries.length + 1 : idx + 1 };
  }

  public reset(): void {
    this.entries = sortEntries(PRO_BENCHMARKS);
    this.save();
  }
}
