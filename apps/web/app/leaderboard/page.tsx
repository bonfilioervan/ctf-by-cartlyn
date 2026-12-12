'use client';
import clsx from 'clsx';
import Link from 'next/link';
import { useState } from 'react';
import { Crown } from 'lucide-react';
import { useAuth } from '@/components/auth';
import { RankBadge } from '@/components/rank';
import { Avatar, ErrorBox, PageHeader, Panel, Spinner, Tabs } from '@/components/ui';
import { useApi } from '@/lib/hooks';
import type { RankInfo } from '@/lib/rank';

type Pool = 'overall' | 'practice' | 'learning' | 'competition';

interface Entry {
  position: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  score: number;
  totalXp: number;
  practiceXp: number;
  learningXp: number;
  competitionXp: number;
  solves: number;
  rank: RankInfo;
}

const POOL_LABEL: Record<Pool, string> = { overall: 'Total XP', practice: 'Practice XP', learning: 'Learning XP', competition: 'Competition XP' };

export default function LeaderboardPage() {
  const { user } = useAuth();
  const [pool, setPool] = useState<Pool>('overall');
  const { data, error, loading } = useApi<{ pool: Pool; entries: Entry[]; me: Entry | null }>(`/leaderboard?pool=${pool}`);
  const top = data?.entries.slice(0, 3) ?? [];

  return (
    <div>
      <PageHeader kicker="hall of fame · all-time" title="Leaderboard Global">
        Peringkat global sepanjang masa. Karena Learning XP dan Competition XP kini terpisah, kamu bisa melihat papan peringkat per sumber XP maupun gabungannya.
      </PageHeader>
      <div className="mb-6">
        <Tabs
          value={pool}
          onChange={setPool}
          items={[
            { value: 'overall', label: 'Overall' },
            { value: 'practice', label: 'Practice' },
            { value: 'learning', label: 'Learning' },
            { value: 'competition', label: 'Competition' },
          ]}
        />
      </div>
      {loading && !data && <Spinner />}
      {error && <ErrorBox message={error.message} />}

      {top.length > 0 && (
        <div className="mb-8 grid gap-4 md:grid-cols-3">
          {[top[1], top[0], top[2]].filter(Boolean).map((e) => (
            <Panel key={e.username} tag={e.position === 1} className={clsx('text-center', e.position === 1 && 'md:-mt-4 border-cy-red/60 shadow-neon')}>
              {e.position === 1 && <Crown className="mx-auto mb-2 h-6 w-6 text-amber-400" />}
              <p className="font-display text-4xl font-black text-cy-red">#{e.position}</p>
              <div className="my-3 flex justify-center"><Avatar name={e.displayName} url={e.avatarUrl} size={48} /></div>
              <Link href={`/profile/${e.username}`} className="font-mono text-white hover:text-cy-red">{e.username}</Link>
              <div className="mt-2"><RankBadge rank={e.rank} /></div>
              <p className="mt-3 font-display text-xl font-bold text-white">{e.score} <span className="text-xs text-cy-muted">{POOL_LABEL[pool]}</span></p>
            </Panel>
          ))}
        </div>
      )}

      <Panel className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-cy-line text-left font-mono text-[11px] uppercase tracking-widest text-cy-muted">
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">Hacker</th>
              <th className="px-4 py-3">Rank</th>
              <th className="px-4 py-3 text-right">Solve</th>
              <th className="px-4 py-3 text-right">{POOL_LABEL[pool]}</th>
            </tr>
          </thead>
          <tbody>
            {(data?.entries ?? []).map((e) => (
              <tr key={e.username} className={clsx('border-b border-cy-line/60 transition hover:bg-white/[0.02]', e.username === user?.username && 'bg-cy-red/10')}>
                <td className="px-4 py-3 font-display font-bold text-cy-red">{e.position}</td>
                <td className="px-4 py-3">
                  <Link href={`/profile/${e.username}`} className="flex items-center gap-3">
                    <Avatar name={e.displayName} url={e.avatarUrl} size={28} />
                    <span>
                      <span className="block font-mono text-white">{e.username}</span>
                      <span className="block text-xs text-cy-dim">{e.displayName}</span>
                    </span>
                  </Link>
                </td>
                <td className="px-4 py-3"><RankBadge rank={e.rank} /></td>
                <td className="px-4 py-3 text-right font-mono">{e.solves}</td>
                <td className="px-4 py-3 text-right font-display font-bold text-white">{e.score}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.entries.length === 0 && <p className="p-8 text-center text-sm text-cy-muted">Belum ada data untuk pool ini.</p>}
      </Panel>
    </div>
  );
}
