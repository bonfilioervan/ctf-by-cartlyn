'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { CheckCircle2, Circle, Flag, TerminalSquare } from 'lucide-react';
import { DifficultyBadge, ErrorBox, PageHeader, Panel, Spinner } from '@/components/ui';
import type { Difficulty } from '@/lib/format';
import { useApi } from '@/lib/hooks';

interface PathDetail {
  slug: string;
  title: string;
  description: string;
  level: Difficulty;
  lessons: { id: string; slug: string; title: string; order: number; xpReward: number; completed: boolean; hasChallenge: boolean; hasLab: boolean }[];
}

export default function PathPage() {
  const { path } = useParams<{ path: string }>();
  const { data, error, loading } = useApi<PathDetail>(`/learning/paths/${path}`);
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data) return null;
  const done = data.lessons.filter((l) => l.completed).length;
  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/learn" className="label mb-4 inline-block hover:text-white">← Learning paths</Link>
      <PageHeader kicker={`${done}/${data.lessons.length} selesai`} title={data.title} actions={<DifficultyBadge value={data.level} />}>
        {data.description}
      </PageHeader>
      <ol className="relative space-y-3 border-l border-cy-line2 pl-6">
        {data.lessons.map((l) => (
          <li key={l.id} className="relative">
            <span className="absolute -left-[34px] top-5 bg-cy-bg">
              {l.completed ? <CheckCircle2 className="h-5 w-5 text-cy-ok" /> : <Circle className="h-5 w-5 text-cy-red" />}
            </span>
            <Link href={`/learn/${data.slug}/${l.slug}`}>
              <Panel hover className="flex items-center justify-between gap-4 p-4">
                <div>
                  <p className="label mb-1">Lesson {l.order}</p>
                  <p className="font-semibold text-white">{l.title}</p>
                  <div className="mt-2 flex gap-3 font-mono text-[11px] text-cy-muted">
                    {l.hasLab && <span className="flex items-center gap-1"><TerminalSquare className="h-3 w-3 text-cy-red" /> Lab</span>}
                    {l.hasChallenge && <span className="flex items-center gap-1"><Flag className="h-3 w-3 text-cy-red" /> Challenge</span>}
                  </div>
                </div>
                <span className="font-display text-sm font-bold text-cy-red">+{l.xpReward} XP</span>
              </Panel>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
