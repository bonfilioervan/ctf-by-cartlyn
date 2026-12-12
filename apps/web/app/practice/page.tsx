'use client';
import clsx from 'clsx';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { CheckCircle2, Search, TerminalSquare, Users } from 'lucide-react';
import { CategoryBadge, DifficultyBadge, Empty, ErrorBox, PageHeader, Panel, Spinner } from '@/components/ui';
import { CATEGORIES, DIFFICULTIES, type Category, type Difficulty } from '@/lib/format';
import { useApi } from '@/lib/hooks';

interface Item {
  id: string;
  slug: string;
  title: string;
  category: Category;
  difficulty: Difficulty;
  points: number;
  hasLab: boolean;
  solveCount: number;
  solved: boolean;
  author: { username: string };
}

export default function PracticePage() {
  const [category, setCategory] = useState<Category | ''>('');
  const [difficulty, setDifficulty] = useState<Difficulty | ''>('');
  const [status, setStatus] = useState<'all' | 'solved' | 'unsolved'>('all');
  const [q, setQ] = useState('');
  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (category) p.set('category', category);
    if (difficulty) p.set('difficulty', difficulty);
    if (status !== 'all') p.set('status', status);
    return p.toString();
  }, [category, difficulty, status]);
  const { data, error, loading } = useApi<Item[]>(`/challenges${query ? `?${query}` : ''}`);
  const items = (data ?? []).filter((c) => !q || c.title.toLowerCase().includes(q.toLowerCase()));
  const solved = (data ?? []).filter((c) => c.solved).length;

  const chip = (active: boolean) =>
    clsx('border px-3 py-1 font-mono text-[11px] uppercase tracking-[0.15em] transition', active ? 'border-cy-red bg-cy-red/15 text-white' : 'border-cy-line text-cy-muted hover:text-white');

  return (
    <div>
      <PageHeader kicker="practice mode" title="Challenges" actions={<span className="font-mono text-sm text-cy-muted">{solved}/{data?.length ?? 0} solved</span>}>
        Latih skill di berbagai kategori. XP diberikan sekali per challenge; buka hint mengurangi reward.
      </PageHeader>

      <Panel className="mb-6 space-y-4 p-4">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-cy-dim" />
          <input className="input pl-9" placeholder="Cari challenge..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={chip(!category)} onClick={() => setCategory('')}>Semua</button>
          {CATEGORIES.map((c) => (
            <button key={c} className={chip(category === c)} onClick={() => setCategory(c)}>{c}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={chip(!difficulty)} onClick={() => setDifficulty('')}>Semua level</button>
          {DIFFICULTIES.map((d) => (
            <button key={d} className={chip(difficulty === d)} onClick={() => setDifficulty(d)}>{d}</button>
          ))}
          <span className="mx-1 w-px bg-cy-line" />
          {(['all', 'unsolved', 'solved'] as const).map((s) => (
            <button key={s} className={chip(status === s)} onClick={() => setStatus(s)}>{s}</button>
          ))}
        </div>
      </Panel>

      {loading && !data && <Spinner />}
      {error && <ErrorBox message={error.message} />}
      {data && items.length === 0 && <Empty title="Tidak ada challenge yang cocok" />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((c) => (
          <Link key={c.id} href={`/practice/${c.slug}`}>
            <Panel hover className={clsx('flex h-full flex-col p-5', c.solved && 'border-emerald-800/60')}>
              <div className="mb-3 flex items-center justify-between">
                <CategoryBadge value={c.category} />
                {c.solved ? <CheckCircle2 className="h-4 w-4 text-cy-ok" /> : <span className="font-display text-lg font-black text-cy-red">{c.points}</span>}
              </div>
              <h3 className="mb-4 flex-1 font-semibold leading-snug text-white">{c.title}</h3>
              <div className="flex items-center justify-between">
                <DifficultyBadge value={c.difficulty} />
                <span className="flex items-center gap-3 font-mono text-[11px] text-cy-muted">
                  {c.hasLab && <TerminalSquare className="h-3.5 w-3.5 text-cy-red" aria-label="Memiliki lab" />}
                  <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {c.solveCount}</span>
                </span>
              </div>
            </Panel>
          </Link>
        ))}
      </div>
    </div>
  );
}
