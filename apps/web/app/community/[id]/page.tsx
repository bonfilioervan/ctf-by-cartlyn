'use client';
import clsx from 'clsx';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowDown, ArrowUp, EyeOff, Flag as FlagIcon, Lock, Pin, Trash2 } from 'lucide-react';
import { useAuth } from '@/components/auth';
import { Markdown } from '@/components/markdown';
import { useToast } from '@/components/toast';
import { Avatar, Badge, Button, ErrorBox, LinkButton, Panel, Spinner } from '@/components/ui';
import { apiDelete, apiPatch, apiPost, ApiError } from '@/lib/api';
import { hasRole, relTime } from '@/lib/format';
import { useApi } from '@/lib/hooks';

interface Post {
  id: string;
  title: string;
  body: string | null;
  tag: string;
  pinned: boolean;
  locked: boolean;
  hidden: boolean;
  score: number;
  myVote: number;
  isAuthor: boolean;
  writeupLocked: boolean;
  createdAt: string;
  challenge: { id: string; slug: string; title: string } | null;
  author: { username: string; displayName: string; avatarUrl: string | null; role: string };
  comments: { id: string; body: string; hidden: boolean; createdAt: string; author: { username: string; displayName: string; avatarUrl: string | null; role: string } }[];
}

export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();
  const { data, error, loading, reload, setData } = useApi<Post>(`/community/posts/${id}`);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const isMod = hasRole(user?.role, 'MODERATOR');

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data) return null;

  const vote = async (value: number) => {
    if (!user) return router.push('/login');
    const v = data.myVote === value ? 0 : value;
    try {
      const r = await apiPost<{ score: number; myVote: number }>(`/community/posts/${data.id}/vote`, { value: v });
      setData({ ...data, score: r.score, myVote: r.myVote });
    } catch (e) {
      toast((e as ApiError).message, 'error');
    }
  };
  const report = async (targetType: 'POST' | 'COMMENT', targetId: string) => {
    const reason = prompt('Alasan laporan (min. 5 karakter):');
    if (!reason) return;
    try {
      await apiPost('/community/reports', { targetType, targetId, reason });
      toast('Laporan terkirim ke moderator. Terima kasih!', 'ok');
    } catch (e) {
      toast((e as ApiError).message, 'error');
    }
  };
  const sendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiPost(`/community/posts/${data.id}/comments`, { body: comment });
      setComment('');
      reload();
    } catch (err) {
      toast((err as ApiError).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const moderate = async (patch: Partial<Pick<Post, 'pinned' | 'locked' | 'hidden'>>) => {
    try {
      await apiPatch(`/moderation/posts/${data.id}`, patch);
      reload();
    } catch (e) {
      toast((e as ApiError).message, 'error');
    }
  };
  const hideComment = async (cid: string, hidden: boolean) => {
    await apiPatch(`/moderation/comments/${cid}/${hidden ? 'hide' : 'unhide'}`).catch((e) => toast((e as ApiError).message, 'error'));
    reload();
  };
  const remove = async () => {
    if (!confirm('Hapus post ini?')) return;
    await apiDelete(`/community/posts/${data.id}`);
    router.push('/community');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/community" className="label inline-block hover:text-white">← Forum</Link>
      <Panel tag className="flex gap-5 p-6">
        <div className="flex flex-col items-center gap-1 font-mono">
          <button onClick={() => vote(1)} className={clsx('p-1 hover:text-cy-red', data.myVote === 1 ? 'text-cy-red' : 'text-cy-muted')} aria-label="Upvote"><ArrowUp className="h-5 w-5" /></button>
          <span className="text-lg text-white">{data.score}</span>
          <button onClick={() => vote(-1)} className={clsx('p-1 hover:text-cy-red', data.myVote === -1 ? 'text-cy-red' : 'text-cy-muted')} aria-label="Downvote"><ArrowDown className="h-5 w-5" /></button>
        </div>
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge tone="red">{data.tag}</Badge>
            {data.pinned && <Badge><Pin className="h-3 w-3" /> pinned</Badge>}
            {data.locked && <Badge><Lock className="h-3 w-3" /> locked</Badge>}
            {data.hidden && <Badge tone="muted">hidden</Badge>}
            {data.challenge && <Link href={`/practice/${data.challenge.slug}`} className="font-mono text-xs text-cy-muted hover:text-cy-red">↳ {data.challenge.title}</Link>}
          </div>
          <h1 className="h-display text-xl text-white md:text-2xl">{data.title}</h1>
          <p className="mb-6 mt-2 flex items-center gap-2 font-mono text-xs text-cy-dim">
            <Avatar name={data.author.displayName} url={data.author.avatarUrl} size={18} />
            <Link href={`/profile/${data.author.username}`} className="hover:text-white">@{data.author.username}</Link>
            {data.author.role !== 'USER' && <Badge tone="red">{data.author.role}</Badge>} · {relTime(data.createdAt)}
          </p>
          {data.writeupLocked ? (
            <div className="border border-cy-red/40 bg-cy-red/5 p-6 text-center">
              <Lock className="mx-auto mb-3 h-6 w-6 text-cy-red" />
              <p className="mb-4 text-sm text-cy-text">Writeup ini terkunci. Solve challenge <b>{data.challenge?.title}</b> dulu untuk membacanya.</p>
              {data.challenge && <LinkButton href={`/practice/${data.challenge.slug}`}>Kerjakan challenge</LinkButton>}
            </div>
          ) : (
            <Markdown>{data.body ?? ''}</Markdown>
          )}
          <div className="mt-6 flex flex-wrap gap-2 border-t border-cy-line pt-4">
            {user && !data.isAuthor && <Button variant="ghost" onClick={() => report('POST', data.id)}><FlagIcon className="h-3.5 w-3.5" /> Laporkan</Button>}
            {(data.isAuthor || isMod) && <Button variant="ghost" onClick={remove}><Trash2 className="h-3.5 w-3.5" /> Hapus</Button>}
            {isMod && (
              <>
                <Button variant="outline" onClick={() => moderate({ pinned: !data.pinned })}><Pin className="h-3.5 w-3.5" /> {data.pinned ? 'Unpin' : 'Pin'}</Button>
                <Button variant="outline" onClick={() => moderate({ locked: !data.locked })}><Lock className="h-3.5 w-3.5" /> {data.locked ? 'Unlock' : 'Lock'}</Button>
                <Button variant="danger" onClick={() => moderate({ hidden: !data.hidden })}><EyeOff className="h-3.5 w-3.5" /> {data.hidden ? 'Tampilkan' : 'Sembunyikan'}</Button>
              </>
            )}
          </div>
        </div>
      </Panel>

      {!data.writeupLocked && (
        <Panel>
          <p className="label mb-4">{data.comments.length} komentar</p>
          <div className="space-y-4">
            {data.comments.map((c) => (
              <div key={c.id} className={clsx('border-l-2 border-cy-line2 pl-4', c.hidden && 'opacity-40')}>
                <p className="mb-1 flex items-center gap-2 font-mono text-xs text-cy-dim">
                  <Avatar name={c.author.displayName} url={c.author.avatarUrl} size={16} />
                  <Link href={`/profile/${c.author.username}`} className="text-cy-text hover:text-cy-red">@{c.author.username}</Link>
                  {c.author.role !== 'USER' && <Badge tone="red">{c.author.role}</Badge>} · {relTime(c.createdAt)}
                  {c.hidden && <Badge tone="muted">hidden</Badge>}
                  <span className="ml-auto flex gap-2">
                    {user && c.author.username !== user.username && (
                      <button onClick={() => report('COMMENT', c.id)} className="hover:text-cy-red" aria-label="Laporkan komentar"><FlagIcon className="h-3 w-3" /></button>
                    )}
                    {isMod && (
                      <button onClick={() => hideComment(c.id, !c.hidden)} className="hover:text-cy-red" aria-label="Sembunyikan komentar"><EyeOff className="h-3 w-3" /></button>
                    )}
                  </span>
                </p>
                <Markdown>{c.body}</Markdown>
              </div>
            ))}
          </div>
          {user ? (
            data.locked && !isMod ? (
              <p className="mt-6 font-mono text-xs text-cy-dim">🔒 Diskusi dikunci oleh moderator.</p>
            ) : (
              <form onSubmit={sendComment} className="mt-6 space-y-3">
                <textarea className="input min-h-[100px]" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Tulis komentar (markdown)..." maxLength={5000} required />
                <Button type="submit" loading={busy}>Kirim</Button>
              </form>
            )
          ) : (
            <p className="mt-6 text-sm text-cy-muted"><Link href="/login" className="text-cy-red underline">Login</Link> untuk berkomentar.</p>
          )}
        </Panel>
      )}
    </div>
  );
}
