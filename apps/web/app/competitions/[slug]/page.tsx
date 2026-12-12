'use client';
import clsx from 'clsx';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { CheckCircle2, Droplet, Swords, TerminalSquare, Users } from 'lucide-react';
import { useAuth } from '@/components/auth';
import { Markdown } from '@/components/markdown';
import { useToast } from '@/components/toast';
import { Badge, Button, CategoryBadge, DifficultyBadge, Empty, ErrorBox, LinkButton, Panel, Spinner, Tabs } from '@/components/ui';
import { apiPost, ApiError } from '@/lib/api';
import type { Category, Difficulty } from '@/lib/format';
import { useApi } from '@/lib/hooks';

interface Detail {
  id: string;
  slug: string;
  title: string;
  description: string;
  isPublic: boolean;
  joined: boolean;
  participantCount: number;
  challenges: { id: string; slug: string; title: string; category: Category; difficulty: Difficulty; currentPoints: number; initialPoints: number; solveCount: number; solved: boolean; hasLab: boolean }[];
}
interface Board {
  rows: { position: number; username: string; displayName: string; score: number; solves: number; firstBloods: number; lastSolveAt: string | null }[];
}

export default function CompetitionPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<'challenges' | 'scoreboard' | 'info'>('challenges');
  const { data, error, loading, reload } = useApi<Detail>(`/competitions/${slug}`);
  const board = useApi<Board>(`/competitions/${slug}/scoreboard`);
  const [joining, setJoining] = useState(false);

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data) return null;

  const join = async () => {
    setJoining(true);
    try {
      await apiPost(`/competitions/${data.id}/join`);
      toast('Kamu terdaftar di kompetisi ini!', 'ok');
      reload();
      board.reload();
    } catch (e) {
      toast((e as ApiError).message, 'error');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="space-y-6">
      <Link href="/competitions" className="label inline-block hover:text-white">← Semua kompetisi</Link>
      <Panel tag className="p-6 md:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-3 flex items-center gap-2">
              <Badge tone="red"><Swords className="h-3 w-3" /> Selalu terbuka</Badge>
              {data.joined && <Badge tone="ok">Terdaftar</Badge>}
            </div>
            <h1 className="h-display text-3xl text-white">{data.title}</h1>
            <p className="mt-2 font-mono text-xs text-cy-muted">
              <Users className="inline h-3 w-3" /> {data.participantCount} peserta · {data.challenges.length} challenge
            </p>
          </div>
          <div className="text-right">
            {user && !data.joined && <Button onClick={join} loading={joining}>Join kompetisi</Button>}
            {!user && <LinkButton href="/login">Login untuk bermain</LinkButton>}
            {data.joined && <p className="font-mono text-xs text-cy-ok">Kamu sudah bergabung — langsung kerjakan challenge.</p>}
          </div>
        </div>
      </Panel>

      <Tabs value={tab} onChange={setTab} items={[{ value: 'challenges', label: 'Challenges' }, { value: 'scoreboard', label: 'Scoreboard' }, { value: 'info', label: 'Info' }]} />

      {tab === 'info' && (
        <Panel>
          <Markdown>{data.description}</Markdown>
        </Panel>
      )}

      {tab === 'challenges' &&
        (data.challenges.length === 0 ? (
          <Empty title="Belum ada challenge di arena ini" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.challenges.map((c) => (
              <Link key={c.id} href={`/competitions/${data.slug}/${c.slug}`}>
                <Panel hover className={clsx('h-full p-5', c.solved && 'border-emerald-800/60')}>
                  <div className="mb-3 flex items-center justify-between">
                    <CategoryBadge value={c.category} />
                    {c.solved ? <CheckCircle2 className="h-4 w-4 text-cy-ok" /> : <span className="font-display text-xl font-black text-cy-red">{c.currentPoints}</span>}
                  </div>
                  <p className="mb-4 font-semibold text-white">{c.title}</p>
                  <div className="flex items-center justify-between font-mono text-[11px] text-cy-muted">
                    <DifficultyBadge value={c.difficulty} />
                    <span className="flex items-center gap-2">
                      {c.hasLab && <TerminalSquare className="h-3.5 w-3.5 text-cy-red" />}
                      {c.solveCount} solve · max {c.initialPoints}
                    </span>
                  </div>
                </Panel>
              </Link>
            ))}
          </div>
        ))}

      {tab === 'scoreboard' && (
        <Panel className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-cy-line text-left font-mono text-[11px] uppercase tracking-widest text-cy-muted">
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Hacker</th>
                <th className="px-4 py-3 text-right">Solve</th>
                <th className="px-4 py-3 text-right">First blood</th>
                <th className="px-4 py-3 text-right">Skor</th>
              </tr>
            </thead>
            <tbody>
              {(board.data?.rows ?? []).map((r) => (
                <tr key={r.username} className={clsx('border-b border-cy-line/60', r.username === user?.username && 'bg-cy-red/10')}>
                  <td className="px-4 py-3 font-display font-bold text-cy-red">{r.position}</td>
                  <td className="px-4 py-3">
                    <Link href={`/profile/${r.username}`} className="font-mono text-white hover:text-cy-red">{r.username}</Link>
                  </td>
                  <td className="px-4 py-3 text-right font-mono">{r.solves}</td>
                  <td className="px-4 py-3 text-right font-mono text-cy-red">{r.firstBloods > 0 && <><Droplet className="inline h-3 w-3" /> {r.firstBloods}</>}</td>
                  <td className="px-4 py-3 text-right font-display font-bold text-white">{r.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {board.data?.rows.length === 0 && <p className="p-6 text-center text-sm text-cy-muted">Belum ada peserta — jadilah yang pertama!</p>}
        </Panel>
      )}
    </div>
  );
}
