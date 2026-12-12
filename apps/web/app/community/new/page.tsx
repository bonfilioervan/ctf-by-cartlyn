'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { RequireAuth, useAuth } from '@/components/auth';
import { Markdown } from '@/components/markdown';
import { Button, ErrorBox, Field, PageHeader, Panel, Tabs } from '@/components/ui';
import { apiPost, ApiError } from '@/lib/api';
import { hasRole } from '@/lib/format';
import { useApi } from '@/lib/hooks';

function Inner() {
  const { user } = useAuth();
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tag, setTag] = useState('DISCUSSION');
  const [challengeId, setChallengeId] = useState('');
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const solved = useApi<{ id: string; title: string; solved: boolean }[]>(tag === 'WRITEUP' ? '/challenges?status=solved' : null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await apiPost<{ id: string }>('/community/posts', { title, body, tag, ...(tag === 'WRITEUP' ? { challengeId } : {}) });
      router.push(`/community/${r.id}`);
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader kicker="community" title="Post baru" />
      <Panel>
        <form onSubmit={submit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tipe">
              <select className="input" value={tag} onChange={(e) => setTag(e.target.value)}>
                <option value="DISCUSSION">Diskusi</option>
                <option value="QUESTION">Pertanyaan</option>
                <option value="WRITEUP">Writeup</option>
                {hasRole(user?.role, 'MODERATOR') && <option value="ANNOUNCEMENT">Pengumuman</option>}
              </select>
            </Field>
            {tag === 'WRITEUP' && (
              <Field label="Challenge (yang sudah kamu solve)">
                <select className="input" value={challengeId} onChange={(e) => setChallengeId(e.target.value)} required>
                  <option value="">— pilih —</option>
                  {(solved.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>{c.title}</option>
                  ))}
                </select>
              </Field>
            )}
          </div>
          <Field label="Judul">
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} minLength={5} maxLength={160} required />
          </Field>
          <div>
            <Tabs value={view} onChange={setView} items={[{ value: 'edit', label: 'Tulis' }, { value: 'preview', label: 'Preview' }]} />
            <div className="mt-3">
              {view === 'edit' ? (
                <textarea className="input min-h-[260px]" value={body} onChange={(e) => setBody(e.target.value)} minLength={10} maxLength={20000} required placeholder="Markdown didukung..." />
              ) : (
                <div className="min-h-[260px] border border-cy-line p-4"><Markdown>{body || '_kosong_'}</Markdown></div>
              )}
            </div>
          </div>
          {error && <ErrorBox message={error} />}
          <Button type="submit" loading={busy}>Publikasikan</Button>
        </form>
      </Panel>
    </div>
  );
}

export default function NewPostPage() {
  return (
    <RequireAuth>
      <Inner />
    </RequireAuth>
  );
}
