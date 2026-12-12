'use client';
import clsx from 'clsx';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowUp, Lock, MessageSquare, Pin } from 'lucide-react';
import { useAuth } from '@/components/auth';
import { Avatar, Badge, Empty, ErrorBox, LinkButton, PageHeader, Panel, Spinner } from '@/components/ui';
import { relTime } from '@/lib/format';
import { useApi } from '@/lib/hooks';

export type PostTag = 'DISCUSSION' | 'QUESTION' | 'WRITEUP' | 'ANNOUNCEMENT';
interface PostItem {
  id: string;
  title: string;
  tag: PostTag;
  pinned: boolean;
  locked: boolean;
  hidden: boolean;
  score: number;
  createdAt: string;
  challenge: { slug: string; title: string } | null;
  author: { username: string; displayName: string; avatarUrl: string | null; role: string };
  _count: { comments: number };
}

const TAG_TONE: Record<PostTag, 'red' | 'warn' | 'ok' | 'default'> = { ANNOUNCEMENT: 'red', QUESTION: 'warn', WRITEUP: 'ok', DISCUSSION: 'default' };

export default function CommunityPage() {
  const { user } = useAuth();
  const [tag, setTag] = useState<PostTag | ''>('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const qs = new URLSearchParams({ page: String(page), ...(tag ? { tag } : {}), ...(q ? { q } : {}) }).toString();
  const { data, error, loading } = useApi<{ posts: PostItem[]; total: number; pageSize: number }>(`/community/posts?${qs}`);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div>
      <PageHeader kicker="community" title="Forum" actions={user && <LinkButton href="/community/new">Post baru</LinkButton>}>
        Diskusi, tanya-jawab, dan writeup. Writeup hanya bisa dibaca oleh yang sudah solve challenge terkait — <b className="text-white">jangan bagikan flag!</b>
      </PageHeader>
      <div className="mb-5 flex flex-wrap gap-2">
        {(['', 'ANNOUNCEMENT', 'DISCUSSION', 'QUESTION', 'WRITEUP'] as const).map((t) => (
          <button
            key={t || 'all'}
            onClick={() => {
              setTag(t);
              setPage(1);
            }}
            className={clsx('border px-3 py-1 font-mono text-[11px] uppercase tracking-[0.15em]', tag === t ? 'border-cy-red bg-cy-red/15 text-white' : 'border-cy-line text-cy-muted hover:text-white')}
          >
            {t || 'Semua'}
          </button>
        ))}
        <input
          className="input ml-auto w-full sm:w-64"
          placeholder="Cari post..."
          defaultValue={q}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              setQ((e.target as HTMLInputElement).value);
              setPage(1);
            }
          }}
        />
      </div>
      {loading && !data && <Spinner />}
      {error && <ErrorBox message={error.message} />}
      {data?.posts.length === 0 && <Empty title="Belum ada post" />}
      <div className="space-y-3">
        {data?.posts.map((p) => (
          <Link key={p.id} href={`/community/${p.id}`}>
            <Panel hover className={clsx('mb-3 flex gap-4 p-4', p.pinned && 'border-cy-red/50', p.hidden && 'opacity-50')}>
              <div className="flex w-12 shrink-0 flex-col items-center justify-center border-r border-cy-line pr-4 font-mono text-cy-muted">
                <ArrowUp className="h-4 w-4" />
                <span className="text-sm text-white">{p.score}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  {p.pinned && <Pin className="h-3.5 w-3.5 text-cy-red" />}
                  {p.locked && <Lock className="h-3.5 w-3.5 text-cy-muted" />}
                  <Badge tone={TAG_TONE[p.tag]}>{p.tag}</Badge>
                  {p.challenge && <span className="font-mono text-[11px] text-cy-muted">↳ {p.challenge.title}</span>}
                  {p.hidden && <Badge tone="muted">hidden</Badge>}
                </div>
                <p className="truncate font-semibold text-white">{p.title}</p>
                <p className="mt-1 flex items-center gap-2 font-mono text-[11px] text-cy-dim">
                  <Avatar name={p.author.displayName} url={p.author.avatarUrl} size={16} /> @{p.author.username} · {relTime(p.createdAt)}
                </p>
              </div>
              <span className="flex items-center gap-1 self-center font-mono text-xs text-cy-muted">
                <MessageSquare className="h-3.5 w-3.5" /> {p._count.comments}
              </span>
            </Panel>
          </Link>
        ))}
      </div>
      {pages > 1 && (
        <div className="mt-6 flex justify-center gap-2 font-mono text-xs">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="border border-cy-line px-3 py-1 disabled:opacity-40">←</button>
          <span className="px-3 py-1 text-cy-muted">{page}/{pages}</span>
          <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="border border-cy-line px-3 py-1 disabled:opacity-40">→</button>
        </div>
      )}
    </div>
  );
}
