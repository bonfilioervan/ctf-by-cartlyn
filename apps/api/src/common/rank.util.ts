export interface RankTier {
  name: string;
  minXp: number;
  color: string;
}

/** Tingkatan rank berdasarkan XP. Disalin juga di apps/web/lib/rank.ts. */
export const RANKS: RankTier[] = [
  { name: 'Script Kiddie', minXp: 0, color: '#9ca3af' },
  { name: 'Novice', minXp: 100, color: '#f87171' },
  { name: 'Apprentice', minXp: 300, color: '#ef4444' },
  { name: 'Hacker', minXp: 700, color: '#dc2626' },
  { name: 'Elite', minXp: 1500, color: '#ff1f3d' },
  { name: 'Cyber Ninja', minXp: 3000, color: '#ff4d6d' },
  { name: 'Legend', minXp: 6000, color: '#ffd166' },
];

export function rankFor(xp: number) {
  const safe = Math.max(0, Math.floor(xp));
  let idx = 0;
  for (let i = 0; i < RANKS.length; i++) if (safe >= RANKS[i].minXp) idx = i;
  const current = RANKS[idx];
  const next = RANKS[idx + 1] ?? null;
  const progress = next ? (safe - current.minXp) / (next.minXp - current.minXp) : 1;
  return {
    name: current.name,
    color: current.color,
    level: idx + 1,
    xp: safe,
    nextRank: next?.name ?? null,
    nextRankXp: next?.minXp ?? null,
    progress: Math.min(1, Math.max(0, progress)),
  };
}
