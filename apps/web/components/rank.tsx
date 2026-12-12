import type { RankInfo } from '@/lib/rank';

export function RankBadge({ rank }: { rank: Pick<RankInfo, 'name' | 'color' | 'level'> }) {
  return (
    <span className="inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.15em]" style={{ borderColor: rank.color + '88', color: rank.color }}>
      <span className="font-display">LV{rank.level}</span> {rank.name}
    </span>
  );
}

export function XpBar({ rank }: { rank: RankInfo }) {
  return (
    <div>
      <div className="mb-1.5 flex justify-between font-mono text-[11px] text-cy-muted">
        <span>{rank.xp} XP</span>
        <span>{rank.nextRankXp ? `${rank.nextRank} @ ${rank.nextRankXp} XP` : 'MAX RANK'}</span>
      </div>
      <div className="h-2.5 border border-cy-line2 bg-black">
        <div
          className="h-full bg-gradient-to-r from-cy-blood via-cy-red2 to-cy-red shadow-neon transition-all duration-700"
          style={{ width: `${Math.round(rank.progress * 100)}%` }}
        />
      </div>
    </div>
  );
}
