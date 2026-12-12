'use client';
import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import { DifficultyBadge, Empty, ErrorBox, PageHeader, Panel, Spinner } from '@/components/ui';
import type { Difficulty } from '@/lib/format';
import { useApi } from '@/lib/hooks';

interface PathItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  level: Difficulty;
  lessonCount: number;
  totalXp: number;
  completedCount: number;
}

export default function LearnPage() {
  const { data, error, loading } = useApi<PathItem[]>('/learning/paths');
  return (
    <div>
      <PageHeader kicker="learning mode" title="Learning Paths">
        Materi terstruktur dari nol. Setiap lesson berisi penjelasan, quiz, dan lab Docker untuk praktik langsung.
      </PageHeader>
      {loading && <Spinner />}
      {error && <ErrorBox message={error.message} />}
      {data && data.length === 0 && <Empty title="Belum ada learning path" />}
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {data?.map((p, i) => {
          const pct = p.lessonCount ? Math.round((p.completedCount / p.lessonCount) * 100) : 0;
          return (
            <Link key={p.id} href={`/learn/${p.slug}`}>
              <Panel hover tag className="flex h-full flex-col p-6">
                <div className="mb-4 flex items-center justify-between">
                  <span className="font-display text-4xl font-black text-cy-red/30">{String(i + 1).padStart(2, '0')}</span>
                  <DifficultyBadge value={p.level} />
                </div>
                <h2 className="h-display mb-2 text-lg text-white">{p.title}</h2>
                <p className="mb-6 flex-1 text-sm text-cy-muted">{p.description}</p>
                <div className="mb-2 flex justify-between font-mono text-[11px] text-cy-muted">
                  <span className="flex items-center gap-1"><BookOpen className="h-3 w-3" /> {p.completedCount}/{p.lessonCount} lesson</span>
                  <span>{p.totalXp} XP</span>
                </div>
                <div className="h-1.5 bg-black">
                  <div className="h-full bg-cy-red shadow-neon" style={{ width: `${pct}%` }} />
                </div>
              </Panel>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
