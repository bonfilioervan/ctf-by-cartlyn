'use client';
import Link from 'next/link';
import { useState } from 'react';
import { RequireAuth } from '@/components/auth';
import { Markdown } from '@/components/markdown';
import { useToast } from '@/components/toast';
import { Badge, Button, CategoryBadge, DifficultyBadge, Empty, ErrorBox, PageHeader, Panel, Spinner, Tabs } from '@/components/ui';
import { apiPatch, ApiError } from '@/lib/api';
import { relTime, type Category, type Difficulty } from '@/lib/format';
import { useApi } from '@/lib/hooks';

interface Pending {
  id: string;
  title: string;
  description: string;
  category: Category;
  difficulty: Difficulty;
  points: number;
  dynamicFlag: boolean;
  availableInPractice: boolean;
  updatedAt: string;
  author: { username: string };
  labImage: { name: string } | null;
  hints: { content: string }[];
}
interface WarningItem {
  id: string;
  reason: string;
  automatic: boolean;
  createdAt: string;
  user: { username: string };
  issuedBy: { username: string } | null;
}
interface Report {
  id: string;
  targetType: string;
  targetId: string;
  reason: string;
  status: string;
  createdAt: string;
  resolution: string | null;
  reporter: { username: string };
  handledBy: { username: string } | null;
  target: { title?: string; excerpt?: string; postId?: string; slug?: string; author?: { username: string }; hidden?: boolean } | null;
}

function ChallengeQueue() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<Pending[]>('/moderation/challenges');
  const [open, setOpen] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const review = async (id: string, approve: boolean) => {
    try {
      await apiPatch(`/moderation/challenges/${id}/${approve ? 'approve' : 'reject'}`, notes[id] ? { note: notes[id] } : {});
      toast(approve ? 'Challenge diterbitkan' : 'Challenge ditolak', approve ? 'ok' : 'info');
      reload();
    } catch (e) {
      toast((e as ApiError).message, 'error');
    }
  };
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data?.length) return <Empty title="Antrian review kosong" />;
  return (
    <div className="space-y-4">
      {data.map((c) => (
        <Panel key={c.id} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <CategoryBadge value={c.category} />
                <DifficultyBadge value={c.difficulty} />
                <Badge>{c.points} pts</Badge>
                {c.labImage && <Badge tone="red">Lab: {c.labImage.name}</Badge>}
                {c.dynamicFlag && <Badge tone="warn">dynamic flag</Badge>}
                {!c.availableInPractice && <Badge tone="muted">khusus kompetisi</Badge>}
              </div>
              <p className="font-semibold text-white">{c.title}</p>
              <p className="font-mono text-[11px] text-cy-dim">oleh @{c.author.username} · {relTime(c.updatedAt)}</p>
            </div>
            <Button variant="ghost" onClick={() => setOpen(open === c.id ? null : c.id)}>{open === c.id ? 'Tutup' : 'Review'}</Button>
          </div>
          {open === c.id && (
            <>
              <div className="border border-cy-line p-4"><Markdown>{c.description}</Markdown></div>
              {c.hints.length > 0 && (
                <ul className="space-y-1 text-sm text-cy-muted">
                  {c.hints.map((h, i) => <li key={i}>Hint #{i + 1} (gratis): {h.content}</li>)}
                </ul>
              )}
              <textarea className="input" placeholder="Catatan review (wajib jika menolak)" value={notes[c.id] ?? ''} onChange={(e) => setNotes({ ...notes, [c.id]: e.target.value })} />
              <div className="flex gap-2">
                <Button onClick={() => review(c.id, true)}>Approve & terbitkan</Button>
                <Button variant="danger" onClick={() => review(c.id, false)}>Tolak</Button>
              </div>
            </>
          )}
        </Panel>
      ))}
    </div>
  );
}

function Reports() {
  const toast = useToast();
  const [status, setStatus] = useState<'OPEN' | 'RESOLVED' | 'DISMISSED'>('OPEN');
  const { data, error, loading, reload } = useApi<Report[]>(`/moderation/reports?status=${status}`);
  const resolve = async (id: string, action: 'dismiss' | 'hide' | 'warn' | 'ban') => {
    const resolution = action === 'ban' || action === 'warn' ? prompt(action === 'ban' ? 'Alasan ban:' : 'Alasan peringatan:') ?? undefined : undefined;
    if ((action === 'ban' || action === 'warn') && !resolution) return;
    try {
      await apiPatch(`/moderation/reports/${id}`, { action, ...(resolution ? { resolution } : {}) });
      toast('Laporan ditangani', 'ok');
      reload();
    } catch (e) {
      toast((e as ApiError).message, 'error');
    }
  };
  return (
    <div className="space-y-4">
      <Tabs value={status} onChange={setStatus} items={[{ value: 'OPEN', label: 'Open' }, { value: 'RESOLVED', label: 'Resolved' }, { value: 'DISMISSED', label: 'Dismissed' }]} />
      {loading && !data && <Spinner />}
      {error && <ErrorBox message={error.message} />}
      {data?.length === 0 && <Empty title="Tidak ada laporan" />}
      {data?.map((r) => (
        <Panel key={r.id} className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="red">{r.targetType}</Badge>
            <span className="font-mono text-[11px] text-cy-dim">dilaporkan @{r.reporter.username} · {relTime(r.createdAt)}</span>
            {r.handledBy && <span className="font-mono text-[11px] text-cy-dim">· ditangani @{r.handledBy.username}: {r.resolution}</span>}
          </div>
          <p className="text-sm text-white">Alasan: {r.reason}</p>
          {r.target ? (
            <div className="border-l-2 border-cy-red/60 bg-black/40 p-3 text-sm text-cy-muted">
              {r.target.title && <p className="font-semibold text-cy-text">{r.target.title}</p>}
              {r.target.excerpt && <p className="whitespace-pre-wrap">{r.target.excerpt}</p>}
              <p className="mt-1 font-mono text-[11px]">
                pemilik: @{r.target.author?.username}
                {r.target.postId && <> · <Link href={`/community/${r.target.postId}`} className="text-cy-red">lihat konteks</Link></>}
                {r.targetType === 'POST' && <> · <Link href={`/community/${r.targetId}`} className="text-cy-red">lihat post</Link></>}
              </p>
            </div>
          ) : (
            <p className="text-sm text-cy-dim">Konten sudah dihapus.</p>
          )}
          {r.status === 'OPEN' && (
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" onClick={() => resolve(r.id, 'dismiss')}>Abaikan</Button>
              {(r.targetType === 'POST' || r.targetType === 'COMMENT') && <Button variant="outline" onClick={() => resolve(r.id, 'hide')}>Sembunyikan konten</Button>}
              <Button variant="outline" onClick={() => resolve(r.id, 'warn')}>Beri peringatan</Button>
              <Button variant="danger" onClick={() => resolve(r.id, 'ban')}>Ban pemilik</Button>
            </div>
          )}
        </Panel>
      ))}
    </div>
  );
}

function Warnings() {
  const { data, error, loading } = useApi<WarningItem[]>('/moderation/warnings');
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data?.length) return <Empty title="Belum ada peringatan" />;
  return (
    <div className="space-y-3">
      {data.map((w) => (
        <Panel key={w.id} className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={w.automatic ? 'warn' : 'muted'}>{w.automatic ? 'otomatis' : 'manual'}</Badge>
            <span className="font-semibold text-white">@{w.user.username}</span>
            <span className="font-mono text-[11px] text-cy-dim">{relTime(w.createdAt)}</span>
            {w.issuedBy && <span className="font-mono text-[11px] text-cy-dim">· oleh @{w.issuedBy.username}</span>}
          </div>
          <p className="text-sm text-cy-muted">{w.reason}</p>
        </Panel>
      ))}
    </div>
  );
}

export default function ModerationPage() {
  const [tab, setTab] = useState<'challenges' | 'reports' | 'warnings'>('challenges');
  return (
    <RequireAuth role="MODERATOR">
      <PageHeader kicker="moderation" title="Panel Moderasi">
        Review challenge dari creator dan tangani laporan komunitas. Semua aksi tercatat di audit log. Tidak ada ban otomatis — hanya peringatan otomatis.
      </PageHeader>
      <div className="mb-6">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[{ value: 'challenges', label: 'Review challenge' }, { value: 'reports', label: 'Laporan' }, { value: 'warnings', label: 'Peringatan' }]}
        />
      </div>
      {tab === 'challenges' ? <ChallengeQueue /> : tab === 'reports' ? <Reports /> : <Warnings />}
    </RequireAuth>
  );
}
