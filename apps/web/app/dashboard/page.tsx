'use client';
import Link from 'next/link';
import { Activity, Award, BookOpen, Flag, GraduationCap, ShieldAlert, Swords, TerminalSquare, Users } from 'lucide-react';
import { RequireAuth, useAuth } from '@/components/auth';
import { RankBadge, XpBar } from '@/components/rank';
import { Badge, CategoryBadge, DifficultyBadge, ErrorBox, LinkButton, PageHeader, Panel, Spinner, Stat } from '@/components/ui';
import { duration, relTime, type Category, type Difficulty } from '@/lib/format';
import { useApi, useCountdown } from '@/lib/hooks';
import type { RankInfo } from '@/lib/rank';

interface Dashboard {
  xp: number;
  learningXp: number;
  competitionXp: number;
  totalXp: number;
  rank: RankInfo;
  globalPosition: number;
  xpThisWeek: number;
  practice: { solved: number; total: number };
  learning: { completed: number; total: number };
  counts: { certificates: number; achievements: number; warnings: number };
  recentActivity: { id: string; amount: number; reason: string; createdAt: string }[];
  activeLab: { id: string; status: string; expiresAt: string; image: string; challenge: { slug: string; title: string } | null } | null;
  recommended: { slug: string; title: string; category: Category; difficulty: Difficulty; points: number }[];
  competitions: { slug: string; title: string; _count: { challenges: number; participants: number } }[];
}

const REASON: Record<string, string> = {
  solve: 'Solve challenge',
  solve_first_blood: '🩸 First blood',
  lesson_complete: 'Lesson selesai',
};

function ActiveLab({ lab }: { lab: NonNullable<Dashboard['activeLab']> }) {
  const left = useCountdown(lab.expiresAt);
  return (
    <Panel tag className="border-cy-red/50">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <TerminalSquare className="h-6 w-6 text-cy-red" />
          <div>
            <p className="label text-cy-red">Lab aktif</p>
            <p className="font-mono text-sm text-white">
              {lab.image}
              {lab.challenge && <> · {lab.challenge.title}</>}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Badge tone="ok">{left !== null ? duration(left) : '--'}</Badge>
          <LinkButton href={`/labs/${lab.id}`}>Buka terminal</LinkButton>
        </div>
      </div>
    </Panel>
  );
}

function Inner() {
  const { user } = useAuth();
  const { data, error, loading } = useApi<Dashboard>('/me/dashboard');
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data || !user) return null;

  return (
    <div className="space-y-8">
      <PageHeader kicker="operator console" title={`Halo, ${user.displayName}`} actions={<LinkButton href="/practice">Cari challenge</LinkButton>}>
        Lanjutkan misi kamu. Setiap flag membawamu lebih dekat ke rank berikutnya.
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel tag className="p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="label">Rank saat ini</p>
              <p className="mt-1 font-display text-3xl font-black" style={{ color: data.rank.color }}>
                {data.rank.name}
              </p>
            </div>
            <RankBadge rank={data.rank} />
          </div>
          <XpBar rank={data.rank} />
        </Panel>
        <div className="grid grid-cols-2 gap-4">
          <Stat label="Posisi global" value={`#${data.globalPosition}`} />
          <Stat label="XP minggu ini" value={`+${data.xpThisWeek}`} />
          <Stat label="Practice" value={`${data.practice.solved}/${data.practice.total}`} sub="challenge solved" />
          <Stat label="Learning" value={`${data.learning.completed}/${data.learning.total}`} sub="lesson selesai" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Panel tag className="p-4">
          <p className="label mb-1">Practice XP</p>
          <p className="font-display text-2xl font-black text-white">{data.xp}</p>
        </Panel>
        <Panel tag className="p-4">
          <p className="label mb-1">Learning XP</p>
          <p className="font-display text-2xl font-black text-white">{data.learningXp}</p>
        </Panel>
        <Panel tag className="p-4">
          <p className="label mb-1">Competition XP</p>
          <p className="font-display text-2xl font-black text-white">{data.competitionXp}</p>
        </Panel>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Link href="/me/certificates" className="block">
          <Panel className="flex items-center gap-3 p-4 transition hover:border-cy-red/60">
            <GraduationCap className="h-5 w-5 text-cy-red" />
            <div>
              <p className="label">Sertifikat</p>
              <p className="font-display text-lg font-bold text-white">{data.counts.certificates}</p>
            </div>
          </Panel>
        </Link>
        <Link href="/me/achievements" className="block">
          <Panel className="flex items-center gap-3 p-4 transition hover:border-cy-red/60">
            <Award className="h-5 w-5 text-cy-red" />
            <div>
              <p className="label">Achievement</p>
              <p className="font-display text-lg font-bold text-white">{data.counts.achievements}</p>
            </div>
          </Panel>
        </Link>
        <Panel className="flex items-center gap-3 p-4">
          <ShieldAlert className="h-5 w-5 text-cy-red" />
          <div>
            <p className="label">Warning</p>
            <p className="font-display text-lg font-bold text-white">{data.counts.warnings}</p>
          </div>
        </Panel>
      </div>

      {data.activeLab && <ActiveLab lab={data.activeLab} />}

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <p className="label mb-4 flex items-center gap-2"><Flag className="h-3.5 w-3.5 text-cy-red" /> Rekomendasi challenge</p>
          {data.recommended.length === 0 ? (
            <p className="text-sm text-cy-muted">Semua challenge practice sudah kamu selesaikan. Legend! 🏆</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {data.recommended.map((c) => (
                <Link key={c.slug} href={`/practice/${c.slug}`} className="border border-cy-line p-4 transition hover:border-cy-red/60 hover:bg-cy-red/5">
                  <div className="mb-2 flex items-center justify-between">
                    <CategoryBadge value={c.category} />
                    <span className="font-display text-sm font-bold text-cy-red">{c.points}</span>
                  </div>
                  <p className="mb-2 font-semibold text-white">{c.title}</p>
                  <DifficultyBadge value={c.difficulty} />
                </Link>
              ))}
            </div>
          )}
        </Panel>
        <Panel>
          <p className="label mb-4 flex items-center gap-2"><Activity className="h-3.5 w-3.5 text-cy-red" /> Aktivitas XP</p>
          <ul className="space-y-2">
            {data.recentActivity.length === 0 && <li className="text-sm text-cy-muted">Belum ada aktivitas.</li>}
            {data.recentActivity.map((a) => (
              <li key={a.id} className="flex items-center justify-between border-b border-cy-line pb-2 text-sm">
                <span>
                  <span className="block text-cy-text">{REASON[a.reason] ?? a.reason}</span>
                  <span className="font-mono text-[11px] text-cy-dim">{relTime(a.createdAt)}</span>
                </span>
                <span className="font-mono text-cy-ok">+{a.amount}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Panel>
          <p className="label mb-4 flex items-center gap-2"><Swords className="h-3.5 w-3.5 text-cy-red" /> Kompetisi</p>
          {data.competitions.length === 0 ? (
            <p className="text-sm text-cy-muted">Belum ada kompetisi.</p>
          ) : (
            data.competitions.map((c) => (
              <Link key={c.slug} href={`/competitions/${c.slug}`} className="mb-2 flex items-center justify-between border border-cy-line px-3 py-2 hover:border-cy-red/60">
                <span className="text-sm text-white">{c.title}</span>
                <span className="flex items-center gap-1 font-mono text-[11px] text-cy-muted">
                  <Users className="h-3.5 w-3.5" /> {c._count.participants} · {c._count.challenges} challenge
                </span>
              </Link>
            ))
          )}
        </Panel>
        <Panel>
          <p className="label mb-4 flex items-center gap-2"><BookOpen className="h-3.5 w-3.5 text-cy-red" /> Lanjut belajar</p>
          <p className="mb-4 text-sm text-cy-muted">Ikuti learning path terstruktur dengan quiz dan lab langsung.</p>
          <LinkButton href="/learn" variant="outline">Buka Learning Mode</LinkButton>
        </Panel>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <RequireAuth>
      <Inner />
    </RequireAuth>
  );
}
