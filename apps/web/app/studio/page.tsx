'use client';
import Link from 'next/link';
import { RequireAuth } from '@/components/auth';
import { useToast } from '@/components/toast';
import { Badge, Button, CategoryBadge, Empty, ErrorBox, LinkButton, PageHeader, Panel, Spinner } from '@/components/ui';
import { apiDelete, apiPost, ApiError } from '@/lib/api';
import { relTime, type Category } from '@/lib/format';
import { useApi } from '@/lib/hooks';

interface Row {
  id: string;
  slug: string;
  title: string;
  category: Category;
  difficulty: string;
  points: number;
  status: 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'ARCHIVED';
  reviewNote: string | null;
  updatedAt: string;
  author: { username: string };
  _count: { solves: number };
}

const TONE = { DRAFT: 'muted', PENDING_REVIEW: 'warn', APPROVED: 'ok', REJECTED: 'red', ARCHIVED: 'muted' } as const;

function Inner() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<Row[]>('/studio/challenges');
  const act = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast(msg, 'ok');
      reload();
    } catch (e) {
      toast((e as ApiError).message, 'error');
    }
  };
  return (
    <div>
      <PageHeader kicker="creator studio" title="Challenge saya" actions={<LinkButton href="/studio/new">Challenge baru</LinkButton>}>
        Buat challenge → kirim review → moderator menyetujui → challenge terbit. Challenge yang sudah terbit tidak bisa diubah creator.
      </PageHeader>
      {loading && !data && <Spinner />}
      {error && <ErrorBox message={error.message} />}
      {data?.length === 0 && <Empty title="Belum ada challenge">Mulai dengan membuat challenge pertamamu.</Empty>}
      <div className="space-y-3">
        {data?.map((c) => (
          <Panel key={c.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <Badge tone={TONE[c.status]}>{c.status.replace('_', ' ')}</Badge>
                <CategoryBadge value={c.category} />
                <span className="font-mono text-[11px] text-cy-dim">{c.difficulty} · {c.points} pts · {c._count.solves} solve · @{c.author.username} · {relTime(c.updatedAt)}</span>
              </div>
              <p className="font-semibold text-white">{c.title}</p>
              {c.status === 'REJECTED' && c.reviewNote && <p className="mt-1 text-sm text-red-300">Catatan reviewer: {c.reviewNote}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {c.status === 'APPROVED' && <LinkButton href={`/practice/${c.slug}`} variant="ghost">Lihat</LinkButton>}
              {(c.status === 'DRAFT' || c.status === 'REJECTED') && (
                <>
                  <LinkButton href={`/studio/${c.id}`} variant="outline">Edit</LinkButton>
                  <Button onClick={() => act(() => apiPost(`/studio/challenges/${c.id}/submit-review`), 'Dikirim untuk review')}>Kirim review</Button>
                </>
              )}
              <Button variant="danger" onClick={() => confirm('Hapus/arsipkan challenge ini?') && act(() => apiDelete(`/studio/challenges/${c.id}`), 'Challenge dihapus/diarsipkan')}>
                Hapus
              </Button>
            </div>
          </Panel>
        ))}
      </div>
      <p className="mt-8 font-mono text-xs text-cy-dim">
        Tips: tulis deskripsi yang jelas, sertakan jalur logis menuju flag, dan uji challenge-mu sendiri. <Link href="/community" className="text-cy-red">Diskusikan ide di komunitas</Link>.
      </p>
    </div>
  );
}

export default function StudioPage() {
  return (
    <RequireAuth role="CREATOR">
      <Inner />
    </RequireAuth>
  );
}
