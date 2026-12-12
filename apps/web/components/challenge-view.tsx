'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Droplet, Eye, Flag, Lightbulb, Paperclip, Star, Users } from 'lucide-react';
import { apiPost, ApiError } from '@/lib/api';
import { relTime, type Category, type Difficulty } from '@/lib/format';
import { useAuth } from './auth';
import { LabPanel } from './lab-panel';
import { Markdown } from './markdown';
import { useToast } from './toast';
import { Badge, Button, CategoryBadge, DifficultyBadge, ErrorBox, Panel } from './ui';

export interface ChallengeDetail {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: Category;
  difficulty: Difficulty;
  points: number;
  flagFormat: string;
  dynamicFlag: boolean;
  attachmentUrl: string | null;
  author: { username: string; displayName: string };
  lab: { id: string; name: string; description: string; ttlMinutes: number } | null;
  hints: { id: string; order: number; free: boolean; unlocked: boolean; content: string | null }[];
  solveCount: number;
  solved: boolean;
  solvedAt: string | null;
  firstBlood: { username: string; at: string } | null;
  feedback: { average: number | null; count: number; mine: { rating: number; message: string | null } | null };
}

interface SubmitResult {
  correct: boolean;
  alreadySolved?: boolean;
  points?: number;
  xpAwarded?: number;
  firstBlood?: boolean;
  rankUp?: boolean;
  rank?: { name: string };
  achievements?: { code: string; name: string; icon: string }[];
  message: string;
}

/** Tampilan challenge — dipakai Practice Mode dan Competition Mode (submitPath berbeda). */
export function ChallengeView({ c, submitPath, onSolved, pointsLabel }: { c: ChallengeDetail; submitPath: string; onSolved?: () => void; pointsLabel?: string }) {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const [flag, setFlag] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hints, setHints] = useState(c.hints);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!flag.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await apiPost<SubmitResult>(submitPath, { flag: flag.trim() });
      setResult(r);
      if (r.correct && !r.alreadySolved) {
        toast(r.firstBlood ? `🩸 FIRST BLOOD! +${r.xpAwarded} XP` : `Flag benar! +${r.xpAwarded} XP`, r.firstBlood ? 'blood' : 'ok');
        if (r.rankUp) toast(`RANK UP → ${r.rank?.name}`, 'blood');
        for (const a of r.achievements ?? []) toast(`${a.icon} Achievement: ${a.name}`, 'blood');
        setFlag('');
        await refresh();
        onSolved?.();
      }
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  // Hint GRATIS — tanpa konfirmasi/biaya, bisa dilihat kapan saja.
  const unlock = async (id: string) => {
    try {
      const h = await apiPost<{ id: string; content: string }>(`/challenges/hints/${id}/unlock`);
      setHints((hs) => hs.map((x) => (x.id === id ? { ...x, unlocked: true, content: h.content } : x)));
    } catch (err) {
      toast((err as ApiError).message, 'error');
    }
  };

  const solved = c.solved || (result?.correct ?? false);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <Panel tag>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <CategoryBadge value={c.category} />
            <DifficultyBadge value={c.difficulty} />
            {c.dynamicFlag && <Badge tone="warn">Flag dinamis</Badge>}
            {solved && <Badge tone="ok">✓ Solved</Badge>}
          </div>
          <h1 className="h-display mb-1 text-2xl text-white">{c.title}</h1>
          <p className="mb-6 font-mono text-xs text-cy-muted">
            oleh <Link href={`/profile/${c.author.username}`} className="text-cy-red hover:underline">@{c.author.username}</Link>
          </p>
          <Markdown>{c.description}</Markdown>
          {c.attachmentUrl && (
            <a href={c.attachmentUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 border border-cy-line2 px-3 py-2 font-mono text-xs text-cy-text hover:border-cy-red">
              <Paperclip className="h-3.5 w-3.5 text-cy-red" /> Lampiran
            </a>
          )}
        </Panel>

        {c.lab && <LabPanel labImageId={c.lab.id} challengeId={c.id} title={c.lab.name} description={c.lab.description} ttlMinutes={c.lab.ttlMinutes} />}

        <Panel>
          <p className="label mb-3 flex items-center gap-2">
            <Flag className="h-3.5 w-3.5 text-cy-red" /> Submit flag
          </p>
          {!user ? (
            <p className="text-sm text-cy-muted">
              <Link href="/login" className="text-cy-red underline">Login</Link> untuk submit flag.
            </p>
          ) : solved ? (
            <div className="border border-emerald-800/70 bg-emerald-950/30 p-4 font-mono text-sm text-emerald-300">
              ✓ Challenge selesai{result?.points !== undefined ? ` — +${result.points} poin, +${result.xpAwarded} XP` : ''}. {c.solvedAt && `(${relTime(c.solvedAt)})`}
            </div>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
              <input className="input flex-1" value={flag} onChange={(e) => setFlag(e.target.value)} placeholder={c.flagFormat} maxLength={200} autoComplete="off" spellCheck={false} />
              <Button type="submit" loading={busy}>Submit</Button>
            </form>
          )}
          {result && !result.correct && <p className="mt-3 font-mono text-sm text-red-400">✕ {result.message}</p>}
          {error && <div className="mt-3"><ErrorBox message={error} /></div>}
        </Panel>

        {solved && user && <FeedbackPanel challengeId={c.id} initial={c.feedback.mine} />}
      </div>

      <aside className="space-y-4">
        <Panel>
          <p className="label">{pointsLabel ?? 'Poin'}</p>
          <p className="mt-1 font-display text-4xl font-black text-cy-red glow-text">{c.points}</p>
          <div className="mt-4 space-y-2 font-mono text-xs text-cy-muted">
            <p className="flex items-center gap-2"><Users className="h-3.5 w-3.5" /> {c.solveCount} solver</p>
            {c.feedback.average !== null && (
              <p className="flex items-center gap-2 text-cy-warn"><Star className="h-3.5 w-3.5 fill-current" /> {c.feedback.average} / 5 ({c.feedback.count})</p>
            )}
            {c.firstBlood && (
              <p className="flex items-center gap-2 text-cy-red">
                <Droplet className="h-3.5 w-3.5" /> First blood: @{c.firstBlood.username} · {relTime(c.firstBlood.at)}
              </p>
            )}
          </div>
        </Panel>
        {hints.length > 0 && (
          <Panel>
            <p className="label mb-3 flex items-center gap-2"><Lightbulb className="h-3.5 w-3.5 text-cy-warn" /> Hint <Badge tone="ok">GRATIS</Badge></p>
            <div className="space-y-3">
              {hints.map((h, i) => (
                <div key={h.id} className="border border-cy-line p-3">
                  <p className="mb-1 font-mono text-[11px] uppercase tracking-wider text-cy-dim">Hint #{i + 1}</p>
                  {h.unlocked && h.content ? (
                    <Markdown>{h.content}</Markdown>
                  ) : (
                    <Button variant="outline" className="w-full" onClick={() => unlock(h.id)} disabled={!user}>
                      <Eye className="h-3.5 w-3.5" /> Lihat hint
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </Panel>
        )}
      </aside>
    </div>
  );
}

function FeedbackPanel({ challengeId, initial }: { challengeId: string; initial: { rating: number; message: string | null } | null }) {
  const toast = useToast();
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [message, setMessage] = useState(initial?.message ?? '');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(Boolean(initial));

  const save = async () => {
    if (rating < 1) return toast('Pilih rating dulu', 'error');
    setBusy(true);
    try {
      await apiPost(`/challenges/${challengeId}/feedback`, { rating, message: message || undefined });
      setDone(true);
      toast('Terima kasih atas feedback-nya!', 'ok');
    } catch (e) {
      toast((e as ApiError).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel>
      <p className="label mb-3 flex items-center gap-2"><Star className="h-3.5 w-3.5 text-cy-warn" /> Beri feedback challenge ini</p>
      <div className="mb-3 flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)} onClick={() => setRating(n)} aria-label={`${n} bintang`}>
            <Star className={`h-6 w-6 ${(hover || rating) >= n ? 'fill-cy-warn text-cy-warn' : 'text-cy-dim'}`} />
          </button>
        ))}
      </div>
      <textarea className="input min-h-[70px]" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} placeholder="Pesan opsional untuk pembuat challenge..." />
      <div className="mt-3 flex items-center gap-3">
        <Button onClick={save} loading={busy}>{done ? 'Perbarui feedback' : 'Kirim feedback'}</Button>
        {done && <span className="font-mono text-xs text-cy-ok">✓ tersimpan</span>}
      </div>
    </Panel>
  );
}
