'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Droplet } from 'lucide-react';
import { RankBadge, XpBar } from '@/components/rank';
import { Avatar, Badge, CategoryBadge, ErrorBox, Panel, Spinner, Stat } from '@/components/ui';
import { CATEGORIES, relTime, type Category } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import type { RankInfo } from '@/lib/rank';

interface Profile {
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  role: string;
  xp: number;
  learningXp: number;
  competitionXp: number;
  totalXp: number;
  createdAt: string;
  rank: RankInfo;
  globalPosition: number;
  firstBloods: number;
  solvesByCategory: Partial<Record<Category, number>>;
  _count: { solves: number; lessonProgress: number; posts: number };
  recentSolves: { createdAt: string; pointsAwarded: number; firstBlood: boolean; mode: string; challenge: { slug: string; title: string; category: Category } }[];
  achievements: { code: string; name: string; icon: string; description: string; earnedAt: string }[];
  certificates: { serial: string; title: string; issuedAt: string; path: { slug: string; level: string } | null }[];
}

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { data, error, loading } = useApi<Profile>(`/users/${username}`);
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data) return null;
  const max = Math.max(1, ...Object.values(data.solvesByCategory).map((v) => v ?? 0));
  return (
    <div className="space-y-6">
      <Panel tag className="flex flex-col gap-6 p-6 md:flex-row md:items-center">
        <Avatar name={data.displayName} url={data.avatarUrl} size={88} />
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="h-display text-2xl text-white">{data.displayName}</h1>
            {data.role !== 'USER' && <Badge tone="red">{data.role}</Badge>}
          </div>
          <p className="font-mono text-sm text-cy-muted">@{data.username} · bergabung {relTime(data.createdAt)}</p>
          {data.bio && <p className="mt-3 max-w-2xl text-sm text-cy-text/90">{data.bio}</p>}
          <div className="mt-4 max-w-md"><XpBar rank={data.rank} /></div>
        </div>
        <div className="text-center md:text-right">
          <RankBadge rank={data.rank} />
          <p className="mt-2 font-display text-4xl font-black text-cy-red glow-text">#{data.globalPosition}</p>
          <p className="label">global</p>
        </div>
      </Panel>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Total XP" value={data.totalXp} sub={`practice ${data.xp} · learning ${data.learningXp} · kompetisi ${data.competitionXp}`} />
        <Stat label="Solve" value={data._count.solves} />
        <Stat label="First blood" value={data.firstBloods} />
        <Stat label="Lesson" value={data._count.lessonProgress} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <p className="label mb-4">Solve per kategori</p>
          <div className="space-y-3">
            {CATEGORIES.map((c) => {
              const v = data.solvesByCategory[c] ?? 0;
              return (
                <div key={c} className="grid grid-cols-[110px_1fr_30px] items-center gap-3">
                  <CategoryBadge value={c} />
                  <div className="h-2 bg-black"><div className="h-full bg-cy-red shadow-neon" style={{ width: `${(v / max) * 100}%` }} /></div>
                  <span className="text-right font-mono text-xs text-cy-muted">{v}</span>
                </div>
              );
            })}
          </div>
        </Panel>
        <Panel>
          <p className="label mb-4">Solve terbaru</p>
          <ul className="space-y-2">
            {data.recentSolves.length === 0 && <li className="text-sm text-cy-muted">Belum ada solve.</li>}
            {data.recentSolves.map((s, i) => (
              <li key={i} className="flex items-center justify-between border-b border-cy-line pb-2 text-sm">
                <span>
                  <Link href={`/practice/${s.challenge.slug}`} className="text-white hover:text-cy-red">{s.challenge.title}</Link>
                  <span className="ml-2 font-mono text-[11px] text-cy-dim">{s.mode} · {relTime(s.createdAt)}</span>
                </span>
                <span className="flex items-center gap-2 font-mono text-xs">
                  {s.firstBlood && <Droplet className="h-3.5 w-3.5 text-cy-red" />}
                  <span className="text-cy-ok">+{s.pointsAwarded}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <p className="label mb-4">Achievement ({data.achievements.length})</p>
          {data.achievements.length === 0 ? (
            <p className="text-sm text-cy-muted">Belum ada achievement.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {data.achievements.map((a) => (
                <div key={a.code} title={a.description} className="border border-cy-line p-3 text-center">
                  <p className="text-2xl">{a.icon}</p>
                  <p className="mt-1 text-[11px] font-semibold text-white">{a.name}</p>
                </div>
              ))}
            </div>
          )}
        </Panel>
        <Panel>
          <p className="label mb-4">Sertifikat ({data.certificates.length})</p>
          {data.certificates.length === 0 ? (
            <p className="text-sm text-cy-muted">Belum ada sertifikat.</p>
          ) : (
            <ul className="space-y-2">
              {data.certificates.map((c) => (
                <li key={c.serial}>
                  <Link href={`/certificates/${c.serial}`} className="flex items-center justify-between border-b border-cy-line pb-2 text-sm text-white hover:text-cy-red">
                    <span>{c.title}</span>
                    <span className="font-mono text-[11px] text-cy-dim">{relTime(c.issuedAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
