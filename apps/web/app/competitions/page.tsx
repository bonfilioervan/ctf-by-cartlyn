'use client';
import Link from 'next/link';
import { Swords, Users } from 'lucide-react';
import { Badge, Empty, ErrorBox, PageHeader, Panel, Spinner } from '@/components/ui';
import { useApi } from '@/lib/hooks';

export interface CompItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  isPublic: boolean;
  participantCount: number;
  challengeCount: number;
  joined: boolean;
}

export default function CompetitionsPage() {
  const { data, error, loading } = useApi<CompItem[]>('/competitions');
  return (
    <div>
      <PageHeader kicker="competition mode" title="Arena Kompetisi">
        Arena jeopardy yang <b className="text-white">selalu terbuka</b> — mainkan kapan saja, tanpa jadwal atau season. Dynamic scoring: nilai challenge turun setiap ada yang solve. XP masuk ke pool <b className="text-white">Competition</b> yang terpisah.
      </PageHeader>
      {loading && <Spinner />}
      {error && <ErrorBox message={error.message} />}
      {data?.length === 0 && <Empty title="Belum ada kompetisi" />}
      <div className="grid gap-4 md:grid-cols-2">
        {data?.map((c) => (
          <Link key={c.id} href={`/competitions/${c.slug}`}>
            <Panel hover tag className="flex h-full flex-col p-6">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <Badge tone="red"><Swords className="h-3 w-3" /> Live</Badge>
                {!c.isPublic && <Badge tone="muted">privat</Badge>}
                {c.joined && <Badge tone="ok">Terdaftar</Badge>}
              </div>
              <h2 className="h-display text-xl text-white">{c.title}</h2>
              <p className="mt-2 line-clamp-2 flex-1 text-sm text-cy-muted">{c.description.replace(/[*_#`]/g, '')}</p>
              <p className="mt-4 flex items-center gap-2 font-mono text-xs text-cy-muted">
                <Users className="h-3.5 w-3.5" /> {c.participantCount} peserta · {c.challengeCount} challenge
              </p>
            </Panel>
          </Link>
        ))}
      </div>
    </div>
  );
}
