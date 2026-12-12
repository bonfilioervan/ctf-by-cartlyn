/** Salinan dari apps/api/src/common/rank.util.ts — jaga agar tetap sinkron. */
export const RANKS = [
  { name: 'Script Kiddie', minXp: 0, color: '#9ca3af' },
  { name: 'Novice', minXp: 100, color: '#f87171' },
  { name: 'Apprentice', minXp: 300, color: '#ef4444' },
  { name: 'Hacker', minXp: 700, color: '#dc2626' },
  { name: 'Elite', minXp: 1500, color: '#ff1f3d' },
  { name: 'Cyber Ninja', minXp: 3000, color: '#ff4d6d' },
  { name: 'Legend', minXp: 6000, color: '#ffd166' },
];

export interface RankInfo {
  name: string;
  color: string;
  level: number;
  xp: number;
  nextRank: string | null;
  nextRankXp: number | null;
  progress: number;
}

export function rankFor(xp: number): RankInfo {
  const safe = Math.max(0, Math.floor(xp));
  let idx = 0;
  RANKS.forEach((r, i) => {
    if (safe >= r.minXp) idx = i;
  });
  const cur = RANKS[idx];
  const next = RANKS[idx + 1] ?? null;
  return {
    name: cur.name,
    color: cur.color,
    level: idx + 1,
    xp: safe,
    nextRank: next?.name ?? null,
    nextRankXp: next?.minXp ?? null,
    progress: next ? Math.min(1, (safe - cur.minXp) / (next.minXp - cur.minXp)) : 1,
  };
}
