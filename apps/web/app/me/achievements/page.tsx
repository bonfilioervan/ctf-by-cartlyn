'use client';
import { RequireAuth } from '@/components/auth';
import { ErrorBox, PageHeader, Panel, Spinner } from '@/components/ui';
import { useApi } from '@/lib/hooks';

interface AchievementCatalogItem {
  code: string;
  name: string;
  description: string;
  icon: string;
  metric: string;
  threshold: number;
  earned: boolean;
  earnedAt: string | null;
  progress: number;
}

function Inner() {
  const { data, error, loading } = useApi<AchievementCatalogItem[]>('/achievements');
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data) return null;
  const earnedCount = data.filter((a) => a.earned).length;
  return (
    <div className="space-y-8">
      <PageHeader kicker="progress" title="Achievement">
        {earnedCount}/{data.length} achievement sudah kamu buka. Terus selesaikan challenge, lesson, dan kompetisi untuk mengoleksi semuanya.
      </PageHeader>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.map((a) => (
          <Panel key={a.code} tag={a.earned} className={`space-y-2 p-5 ${a.earned ? 'border-cy-red/50' : 'opacity-70'}`}>
            <div className="flex items-center gap-3">
              <span className="text-3xl">{a.icon}</span>
              <div>
                <p className="font-semibold text-white">{a.name}</p>
                <p className="text-xs text-cy-muted">{a.description}</p>
              </div>
            </div>
            <div className="h-1.5 bg-black">
              <div className="h-full bg-cy-red shadow-neon" style={{ width: `${Math.min(100, (a.progress / a.threshold) * 100)}%` }} />
            </div>
            <p className="font-mono text-[11px] text-cy-dim">
              {a.earned ? `Diraih · progres ${a.progress}/${a.threshold}` : `Progres ${a.progress}/${a.threshold}`}
            </p>
          </Panel>
        ))}
      </div>
    </div>
  );
}

export default function AchievementsPage() {
  return (
    <RequireAuth>
      <Inner />
    </RequireAuth>
  );
}
