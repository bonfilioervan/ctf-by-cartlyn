'use client';
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { CATEGORIES, DIFFICULTIES } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import { Markdown } from './markdown';
import { Button, ErrorBox, Field, Panel, Tabs } from './ui';

export interface ChallengeFormValue {
  title: string;
  description: string;
  category: string;
  difficulty: string;
  points: number;
  flag: string;
  dynamicFlag: boolean;
  attachmentUrl: string;
  labImageId: string;
  availableInPractice: boolean;
  hints: { content: string; cost: number }[];
}

export const emptyChallenge: ChallengeFormValue = {
  title: '',
  description: '',
  category: 'WEB',
  difficulty: 'EASY',
  points: 100,
  flag: '',
  dynamicFlag: false,
  attachmentUrl: '',
  labImageId: '',
  availableInPractice: true,
  hints: [],
};

/** Form challenge Creator Studio. Flag dikirim plaintext lewat HTTPS & langsung di-hash HMAC di server. */
export function ChallengeForm({
  initial,
  onSubmit,
  submitting,
  error,
  isEdit,
}: {
  initial: ChallengeFormValue;
  onSubmit: (v: ChallengeFormValue) => void;
  submitting: boolean;
  error: string | null;
  isEdit?: boolean;
}) {
  const [v, setV] = useState<ChallengeFormValue>(initial);
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  const images = useApi<{ id: string; name: string }[]>('/labs/images');
  const set = <K extends keyof ChallengeFormValue>(k: K, val: ChallengeFormValue[K]) => setV((s) => ({ ...s, [k]: val }));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(v);
      }}
      className="space-y-6"
    >
      <Panel className="space-y-5">
        <Field label="Judul">
          <input className="input" value={v.title} onChange={(e) => set('title', e.target.value)} minLength={3} maxLength={80} required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Kategori">
            <select className="input" value={v.category} onChange={(e) => set('category', e.target.value)}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Difficulty">
            <select className="input" value={v.difficulty} onChange={(e) => set('difficulty', e.target.value)}>
              {DIFFICULTIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Poin">
            <input type="number" className="input" value={v.points} min={10} max={1000} onChange={(e) => set('points', Number(e.target.value))} required />
          </Field>
        </div>
        <div>
          <Tabs value={view} onChange={setView} items={[{ value: 'edit', label: 'Deskripsi (markdown)' }, { value: 'preview', label: 'Preview' }]} />
          <div className="mt-3">
            {view === 'edit' ? (
              <textarea className="input min-h-[240px]" value={v.description} onChange={(e) => set('description', e.target.value)} minLength={10} required />
            ) : (
              <div className="min-h-[240px] border border-cy-line p-4"><Markdown>{v.description || '_kosong_'}</Markdown></div>
            )}
          </div>
        </div>
        <Field label="URL lampiran (opsional, https)">
          <input className="input" type="url" value={v.attachmentUrl} onChange={(e) => set('attachmentUrl', e.target.value)} placeholder="https://..." />
        </Field>
      </Panel>

      <Panel className="space-y-5">
        <p className="label text-cy-red">Flag & Lab</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Lab image (opsional)">
            <select className="input" value={v.labImageId} onChange={(e) => set('labImageId', e.target.value)}>
              <option value="">— tanpa lab —</option>
              {(images.data ?? []).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
          </Field>
          <label className="flex items-center gap-3 pt-6 font-mono text-sm">
            <input type="checkbox" checked={v.dynamicFlag} onChange={(e) => set('dynamicFlag', e.target.checked)} disabled={!v.labImageId} className="accent-[#ff1f3d]" />
            Flag dinamis per instance lab
          </label>
        </div>
        {!v.dynamicFlag && (
          <Field label={isEdit ? 'Flag baru (kosongkan untuk mempertahankan flag lama)' : 'Flag'} hint="Disimpan sebagai HMAC-SHA256 — tidak bisa dibaca kembali.">
            <input className="input" value={v.flag} onChange={(e) => set('flag', e.target.value)} placeholder="cartlyn{...}" required={!isEdit} autoComplete="off" />
          </Field>
        )}
        {v.dynamicFlag && <p className="text-sm text-cy-muted">Platform membangkitkan flag unik setiap kali lab dijalankan dan menyuntikkannya ke path di label image <code className="text-cy-red">cartlyn.flag.path</code>.</p>}
        <label className="flex items-center gap-3 font-mono text-sm">
          <input type="checkbox" checked={v.availableInPractice} onChange={(e) => set('availableInPractice', e.target.checked)} className="accent-[#ff1f3d]" />
          Tampilkan di Practice Mode (hilangkan centang untuk challenge khusus kompetisi)
        </label>
      </Panel>

      <Panel className="space-y-4">
        <div className="flex items-center justify-between">
          <p className="label text-cy-red">Hint ({v.hints.length}/5)</p>
          <Button type="button" variant="ghost" disabled={v.hints.length >= 5} onClick={() => set('hints', [...v.hints, { content: '', cost: 10 }])}>
            <Plus className="h-3.5 w-3.5" /> Tambah
          </Button>
        </div>
        {v.hints.map((h, i) => (
          <div key={i} className="grid gap-3 sm:grid-cols-[1fr_120px_auto]">
            <input className="input" value={h.content} placeholder={`Hint #${i + 1}`} onChange={(e) => set('hints', v.hints.map((x, j) => (j === i ? { ...x, content: e.target.value } : x)))} required minLength={3} />
            <input className="input" type="number" min={0} max={500} value={h.cost} onChange={(e) => set('hints', v.hints.map((x, j) => (j === i ? { ...x, cost: Number(e.target.value) } : x)))} />
            <Button type="button" variant="ghost" onClick={() => set('hints', v.hints.filter((_, j) => j !== i))} aria-label="Hapus hint"><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
      </Panel>

      {error && <ErrorBox message={error} />}
      <Button type="submit" loading={submitting}>{isEdit ? 'Simpan perubahan' : 'Simpan sebagai draft'}</Button>
    </form>
  );
}

export function toPayload(v: ChallengeFormValue) {
  return {
    title: v.title,
    description: v.description,
    category: v.category,
    difficulty: v.difficulty,
    points: v.points,
    ...(v.flag && !v.dynamicFlag ? { flag: v.flag } : {}),
    dynamicFlag: v.dynamicFlag,
    ...(v.attachmentUrl ? { attachmentUrl: v.attachmentUrl } : {}),
    ...(v.labImageId ? { labImageId: v.labImageId } : {}),
    availableInPractice: v.availableInPractice,
    hints: v.hints,
  };
}
