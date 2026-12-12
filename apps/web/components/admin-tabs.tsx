'use client';
import { useState } from 'react';
import { CheckCircle2, ShieldAlert, Trash2, XCircle } from 'lucide-react';
import { api, apiDelete, apiPatch, apiPost, apiPut, ApiError } from '@/lib/api';
import { dateTime, relTime, type Role } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import { useAuth } from './auth';
import { useToast } from './toast';
import { Badge, Button, Empty, ErrorBox, Field, Panel, Spinner, Stat } from './ui';

function useAct() {
  const toast = useToast();
  return async (fn: () => Promise<unknown>, ok: string, after?: () => void) => {
    try {
      await fn();
      toast(ok, 'ok');
      after?.();
    } catch (e) {
      toast((e as ApiError).message, 'error');
    }
  };
}

// ================= Overview =================
interface Stats {
  users: { total: number; banned: number; byRole: Record<string, number> };
  challenges: Record<string, number>;
  activity24h: { solves: number; submissions: number; wrongSubmissions: number };
  labs: { active: number; total: number };
  moderation: { openReports: number; pendingChallenges: number };
  competitions: number;
  posts: number;
  securityEvents7d: number;
  warnings7d: number;
  certificates: number;
  feedback: number;
  series: { date: string; solves: number; signups: number }[];
}

export function OverviewTab() {
  const { data, error, loading } = useApi<Stats>('/admin/stats');
  const status = useApi<{ enabled: boolean; dockerOnline: boolean; running: number; maxGlobal: number }>('/labs/status');
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data) return null;
  const max = Math.max(1, ...data.series.map((s) => Math.max(s.solves, s.signups)));
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Users" value={data.users.total} sub={`${data.users.banned} banned`} />
        <Stat label="Challenge terbit" value={data.challenges.APPROVED ?? 0} sub={`${data.moderation.pendingChallenges} menunggu review`} />
        <Stat label="Solve 24 jam" value={data.activity24h.solves} sub={`${data.activity24h.submissions} submit · ${data.activity24h.wrongSubmissions} salah`} />
        <Stat label="Lab aktif" value={`${data.labs.active}/${status.data?.maxGlobal ?? '—'}`} sub={status.data ? (status.data.dockerOnline ? '● docker online' : '✕ docker offline') : ''} />
        <Stat label="Laporan open" value={data.moderation.openReports} />
        <Stat label="Kompetisi" value={data.competitions} />
        <Stat label="Post komunitas" value={data.posts} />
        <Stat label="Security events 7d" value={<span className={data.securityEvents7d ? 'text-cy-red' : ''}>{data.securityEvents7d}</span>} sub="flag sharing, token reuse" />
        <Stat label="Peringatan 7d" value={<span className={data.warnings7d ? 'text-cy-red' : ''}>{data.warnings7d}</span>} sub="otomatis + manual" />
        <Stat label="Sertifikat terbit" value={data.certificates} />
        <Stat label="Feedback masuk" value={data.feedback} />
      </div>
      <Panel>
        <div className="mb-4 flex items-center justify-between">
          <p className="label">Aktivitas 14 hari</p>
          <div className="flex gap-4 font-mono text-[11px] text-cy-muted">
            <span className="flex items-center gap-1"><span className="h-2 w-2 bg-cy-red" /> solve</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 bg-zinc-500" /> user baru</span>
          </div>
        </div>
        <div className="flex h-48 items-end gap-2">
          {data.series.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1" title={`${d.date}: ${d.solves} solve, ${d.signups} user`}>
              <div className="flex h-40 w-full items-end gap-0.5">
                <div className="flex-1 bg-cy-red shadow-neon" style={{ height: `${(d.solves / max) * 100}%` }} />
                <div className="flex-1 bg-zinc-600" style={{ height: `${(d.signups / max) * 100}%` }} />
              </div>
              <span className="font-mono text-[9px] text-cy-dim">{d.date.slice(8)}</span>
            </div>
          ))}
        </div>
      </Panel>
      <Panel>
        <p className="label mb-3">User per role</p>
        <div className="flex flex-wrap gap-3">
          {Object.entries(data.users.byRole).map(([r, n]) => (
            <Badge key={r} tone={r === 'USER' ? 'default' : 'red'}>{r}: {n}</Badge>
          ))}
        </div>
      </Panel>
    </div>
  );
}

// ================= Users =================
interface AdminUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  role: Role;
  xp: number;
  rank: string;
  isBanned: boolean;
  banReason: string | null;
  createdAt: string;
  lastLoginAt: string | null;
}

export function UsersTab() {
  const { user: me } = useAuth();
  const act = useAct();
  const [q, setQ] = useState('');
  const { data, error, loading, reload } = useApi<AdminUser[]>(`/admin/users${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  return (
    <div className="space-y-4">
      <input className="input max-w-sm" placeholder="Cari username/email... (Enter)" onKeyDown={(e) => e.key === 'Enter' && setQ((e.target as HTMLInputElement).value)} />
      {loading && !data && <Spinner />}
      {error && <ErrorBox message={error.message} />}
      <Panel className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-cy-line text-left font-mono text-[11px] uppercase tracking-widest text-cy-muted">
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">XP</th>
              <th className="px-4 py-3">Login terakhir</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((u) => (
              <tr key={u.id} className="border-b border-cy-line/60">
                <td className="px-4 py-3">
                  <p className="font-mono text-white">{u.username}</p>
                  <p className="text-xs text-cy-dim">{u.email}</p>
                </td>
                <td className="px-4 py-3">
                  <select
                    className="input w-36 py-1"
                    value={u.role}
                    disabled={u.id === me?.id}
                    onChange={(e) => act(() => apiPatch(`/admin/users/${u.id}/role`, { role: e.target.value }), `Role ${u.username} diubah`, reload)}
                  >
                    {(['USER', 'CREATOR', 'MODERATOR', 'ADMIN'] as const).map((r) => <option key={r}>{r}</option>)}
                  </select>
                </td>
                <td className="px-4 py-3 font-mono">{u.xp} <span className="text-cy-dim">({u.rank})</span></td>
                <td className="px-4 py-3 font-mono text-xs text-cy-muted">{u.lastLoginAt ? relTime(u.lastLoginAt) : '—'}</td>
                <td className="px-4 py-3">
                  {u.isBanned ? (
                    <div className="flex items-center gap-2">
                      <Badge tone="red">banned</Badge>
                      <Button variant="ghost" onClick={() => act(() => apiPost(`/moderation/users/${u.id}/unban`), 'User di-unban', reload)}>Unban</Button>
                    </div>
                  ) : (
                    u.id !== me?.id && (
                      <Button
                        variant="danger"
                        onClick={() => {
                          const reason = prompt(`Alasan ban ${u.username}:`);
                          if (reason) act(() => apiPost(`/moderation/users/${u.id}/ban`, { reason }), 'User diblokir', reload);
                        }}
                      >
                        Ban
                      </Button>
                    )
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}

// ================= Lab images =================
interface LabImage {
  id: string;
  name: string;
  image: string;
  description: string;
  shell: string;
  memoryMb: number;
  cpuMillis: number;
  pidsLimit: number;
  ttlMinutes: number;
  enabled: boolean;
  _count: { instances: number; challenges: number };
}
const blankImage = { name: '', image: '', description: '', shell: '/bin/sh', memoryMb: 256, cpuMillis: 500, pidsLimit: 128, ttlMinutes: 60, enabled: true };

export function LabImagesTab() {
  const act = useAct();
  const toast = useToast();
  const { data, error, loading, reload } = useApi<LabImage[]>('/admin/labs/images');
  const [form, setForm] = useState<typeof blankImage & { id?: string }>(blankImage);
  const save = () => {
    const { id, ...body } = form;
    act(() => (id ? apiPut(`/admin/labs/images/${id}`, body) : apiPost('/admin/labs/images', body)), 'Lab image disimpan', () => {
      setForm(blankImage);
      reload();
    });
  };
  const verify = async (id: string) => {
    const r = await api<{ ok: boolean; error?: string; flagPath?: string | null }>(`/admin/labs/images/${id}/verify`);
    toast(r.ok ? `Image valid ✓ (flag path: ${r.flagPath ?? 'tidak ada'})` : `Tidak valid: ${r.error}`, r.ok ? 'ok' : 'error');
  };
  const num = (k: 'memoryMb' | 'cpuMillis' | 'pidsLimit' | 'ttlMinutes') => (
    <input type="number" className="input" value={form[k]} onChange={(e) => setForm({ ...form, [k]: Number(e.target.value) })} />
  );
  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-3">
        {loading && !data && <Spinner />}
        {error && <ErrorBox message={error.message} />}
        {data?.map((i) => (
          <Panel key={i.id} className="space-y-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <p className="font-semibold text-white">{i.name}</p>
                <Badge tone={i.enabled ? 'ok' : 'muted'}>{i.enabled ? 'enabled' : 'disabled'}</Badge>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => verify(i.id)}>Verifikasi</Button>
                <Button variant="outline" onClick={() => setForm({ id: i.id, name: i.name, image: i.image, description: i.description, shell: i.shell, memoryMb: i.memoryMb, cpuMillis: i.cpuMillis, pidsLimit: i.pidsLimit, ttlMinutes: i.ttlMinutes, enabled: i.enabled })}>Edit</Button>
              </div>
            </div>
            <p className="font-mono text-xs text-cy-red">{i.image}</p>
            <p className="font-mono text-[11px] text-cy-muted">
              {i.memoryMb}MB · {i.cpuMillis / 1000} CPU · {i.pidsLimit} pids · TTL {i.ttlMinutes}m · {i._count.challenges} challenge · {i._count.instances} instance
            </p>
          </Panel>
        ))}
      </div>
      <Panel className="space-y-4">
        <p className="label text-cy-red">{form.id ? 'Edit lab image' : 'Daftarkan lab image'}</p>
        <Field label="Nama"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Image (wajib tag, bukan :latest)" hint="Image harus sudah di-build di host dan berlabel cartlyn.lab=true"><input className="input" value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} placeholder="cartlyn/lab-x:1.0" /></Field>
        <Field label="Deskripsi"><textarea className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Memory (MB, maks 1024)">{num('memoryMb')}</Field>
          <Field label="CPU (milli, maks 2000)">{num('cpuMillis')}</Field>
          <Field label="PIDs (maks 512)">{num('pidsLimit')}</Field>
          <Field label="TTL (menit)">{num('ttlMinutes')}</Field>
        </div>
        <Field label="Shell">
          <select className="input" value={form.shell} onChange={(e) => setForm({ ...form, shell: e.target.value })}>
            {['/bin/sh', '/bin/bash', '/bin/ash'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <label className="flex items-center gap-2 font-mono text-sm"><input type="checkbox" className="accent-[#ff1f3d]" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} /> Enabled</label>
        <div className="flex gap-2">
          <Button onClick={save}>Simpan</Button>
          {form.id && <Button variant="ghost" onClick={() => setForm(blankImage)}>Batal</Button>}
        </div>
      </Panel>
    </div>
  );
}

// ================= Active labs =================
export function LabsTab() {
  const act = useAct();
  const { data, error, loading, reload } = useApi<{ id: string; status: string; createdAt: string; expiresAt: string; containerId: string | null; user: { username: string }; labImage: { name: string } }[]>('/admin/labs/active');
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Button variant="outline" onClick={reload}>Refresh</Button>
        <Button variant="ghost" onClick={() => act(() => apiPost('/admin/labs/cleanup'), 'Container yatim dibersihkan', reload)}>Bersihkan container yatim</Button>
      </div>
      {loading && !data && <Spinner />}
      {error && <ErrorBox message={error.message} />}
      {data?.length === 0 && <Empty title="Tidak ada lab aktif" />}
      {data && data.length > 0 && (
        <Panel className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <tbody>
              {data.map((l) => (
                <tr key={l.id} className="border-b border-cy-line/60">
                  <td className="px-4 py-3 font-mono text-white">@{l.user.username}</td>
                  <td className="px-4 py-3">{l.labImage.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-cy-dim">{l.containerId?.slice(0, 12)}</td>
                  <td className="px-4 py-3 font-mono text-xs text-cy-muted">mulai {relTime(l.createdAt)} · habis {relTime(l.expiresAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="danger" onClick={() => act(() => apiDelete(`/admin/labs/active/${l.id}`), 'Lab dihentikan', reload)}>Kill</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  );
}

// ================= Competitions =================
interface Comp {
  id: string;
  slug: string;
  title: string;
  description: string;
  isPublic: boolean;
  _count?: { challenges: number; participants: number };
}
const blankComp = { title: '', slug: '', description: '', isPublic: true };

function CompChallenges({ comp }: { comp: Comp }) {
  const act = useAct();
  const links = useApi<{ challengeId: string; initialPoints: number; minPoints: number; decay: number; challenge: { title: string; category: string } }[]>(`/competitions/${comp.id}/admin/challenges`);
  const all = useApi<{ id: string; title: string; status: string }[]>('/studio/challenges');
  const [sel, setSel] = useState({ challengeId: '', initialPoints: 500, minPoints: 100, decay: 10 });
  return (
    <div className="mt-4 space-y-3 border-t border-cy-line pt-4">
      {links.data?.map((l) => (
        <div key={l.challengeId} className="flex items-center justify-between text-sm">
          <span>{l.challenge.title} <span className="font-mono text-xs text-cy-dim">({l.challenge.category}) {l.initialPoints}→{l.minPoints}, decay {l.decay}</span></span>
          <Button variant="ghost" onClick={() => act(() => apiDelete(`/competitions/${comp.id}/admin/challenges/${l.challengeId}`), 'Dihapus dari kompetisi', links.reload)}><Trash2 className="h-3.5 w-3.5" /></Button>
        </div>
      ))}
      <div className="grid gap-2 sm:grid-cols-[1fr_90px_90px_80px_auto]">
        <select className="input" value={sel.challengeId} onChange={(e) => setSel({ ...sel, challengeId: e.target.value })}>
          <option value="">— pilih challenge approved —</option>
          {(all.data ?? []).filter((c) => c.status === 'APPROVED').map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <input type="number" className="input" title="Initial" value={sel.initialPoints} onChange={(e) => setSel({ ...sel, initialPoints: Number(e.target.value) })} />
        <input type="number" className="input" title="Minimum" value={sel.minPoints} onChange={(e) => setSel({ ...sel, minPoints: Number(e.target.value) })} />
        <input type="number" className="input" title="Decay" value={sel.decay} onChange={(e) => setSel({ ...sel, decay: Number(e.target.value) })} />
        <Button disabled={!sel.challengeId} onClick={() => act(() => apiPost(`/competitions/${comp.id}/admin/challenges`, sel), 'Challenge ditambahkan', links.reload)}>Tambah</Button>
      </div>
      <p className="font-mono text-[10px] text-cy-dim">initial → minimum poin, decay = jumlah solve hingga nilai mencapai minimum</p>
    </div>
  );
}

export function CompetitionsTab() {
  const act = useAct();
  const { data, reload } = useApi<Comp[]>('/competitions');
  const [form, setForm] = useState<typeof blankComp & { id?: string }>(blankComp);
  const [open, setOpen] = useState<string | null>(null);
  const save = () => {
    const { id, ...f } = form;
    const body = {
      title: f.title,
      slug: f.slug,
      description: f.description,
      isPublic: f.isPublic,
    };
    act(() => (id ? apiPut(`/competitions/${id}`, body) : apiPost('/competitions', body)), 'Kompetisi disimpan', () => {
      setForm(blankComp);
      reload();
    });
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-3">
        {data?.map((c) => (
          <Panel key={c.id} className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-white">{c.title} <Badge tone="red">Selalu terbuka</Badge></p>
                <p className="font-mono text-[11px] text-cy-dim">
                  {c._count?.challenges ?? 0} challenge · {c._count?.participants ?? 0} peserta {c.isPublic ? '' : '· private'}
                </p>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setOpen(open === c.id ? null : c.id)}>Challenge</Button>
                <Button
                  variant="outline"
                  onClick={() => setForm({ id: c.id, title: c.title, slug: c.slug, description: c.description, isPublic: c.isPublic })}
                >
                  Edit
                </Button>
              </div>
            </div>
            {open === c.id && <CompChallenges comp={c} />}
          </Panel>
        ))}
      </div>
      <Panel className="space-y-4">
        <p className="label text-cy-red">{form.id ? 'Edit kompetisi' : 'Kompetisi baru'}</p>
        <Field label="Judul"><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label="Slug"><input className="input" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} /></Field>
        <Field label="Deskripsi (markdown)"><textarea className="input min-h-[100px]" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        <p className="font-mono text-[10px] text-cy-dim">Kompetisi selalu terbuka — tidak ada jadwal mulai/selesai.</p>
        <label className="flex items-center gap-2 font-mono text-sm"><input type="checkbox" className="accent-[#ff1f3d]" checked={form.isPublic} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} /> Publik</label>
        <div className="flex gap-2">
          <Button onClick={save} disabled={!form.title || !form.slug}>Simpan</Button>
          {form.id && <Button variant="ghost" onClick={() => setForm(blankComp)}>Batal</Button>}
        </div>
      </Panel>
    </div>
  );
}

// ================= Learning =================
const sampleQuiz = JSON.stringify([{ question: 'Contoh pertanyaan?', options: ['A', 'B'], answerIndex: 0, explanation: 'Karena A.' }], null, 2);

export function LearningTab() {
  const act = useAct();
  const paths = useApi<{ id: string; slug: string; title: string; lessonCount: number }[]>('/learning/paths');
  const images = useApi<{ id: string; name: string }[]>('/labs/images');
  const [p, setP] = useState({ title: '', slug: '', description: '', level: 'EASY', order: 10 });
  const [l, setL] = useState({ pathId: '', title: '', slug: '', content: '', xpReward: 20, order: 1, labImageId: '', quiz: sampleQuiz });
  const [quizErr, setQuizErr] = useState<string | null>(null);

  const saveLesson = () => {
    let questions: unknown;
    try {
      questions = JSON.parse(l.quiz || '[]');
      setQuizErr(null);
    } catch {
      setQuizErr('Quiz harus JSON valid');
      return;
    }
    act(
      () =>
        apiPost(`/learning/paths/${l.pathId}/lessons`, {
          title: l.title,
          slug: l.slug,
          content: l.content,
          xpReward: l.xpReward,
          order: l.order,
          ...(l.labImageId ? { labImageId: l.labImageId } : {}),
          questions,
        }),
      'Lesson dibuat',
      paths.reload,
    );
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel className="space-y-4">
        <p className="label text-cy-red">Learning path baru</p>
        <Field label="Judul"><input className="input" value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} /></Field>
        <Field label="Slug"><input className="input" value={p.slug} onChange={(e) => setP({ ...p, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} /></Field>
        <Field label="Deskripsi"><textarea className="input" value={p.description} onChange={(e) => setP({ ...p, description: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Level">
            <select className="input" value={p.level} onChange={(e) => setP({ ...p, level: e.target.value })}>{['EASY', 'MEDIUM', 'HARD', 'INSANE'].map((x) => <option key={x}>{x}</option>)}</select>
          </Field>
          <Field label="Urutan"><input type="number" className="input" value={p.order} onChange={(e) => setP({ ...p, order: Number(e.target.value) })} /></Field>
        </div>
        <Button onClick={() => act(() => apiPost('/learning/paths', p), 'Path dibuat', paths.reload)}>Buat path</Button>
        <div className="border-t border-cy-line pt-4">
          <p className="label mb-2">Path yang ada</p>
          {paths.data?.map((x) => <p key={x.id} className="font-mono text-sm text-cy-muted">{x.title} · {x.lessonCount} lesson</p>)}
        </div>
      </Panel>
      <Panel className="space-y-4">
        <p className="label text-cy-red">Lesson baru</p>
        <Field label="Path">
          <select className="input" value={l.pathId} onChange={(e) => setL({ ...l, pathId: e.target.value })}>
            <option value="">— pilih —</option>
            {paths.data?.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Judul"><input className="input" value={l.title} onChange={(e) => setL({ ...l, title: e.target.value })} /></Field>
          <Field label="Slug"><input className="input" value={l.slug} onChange={(e) => setL({ ...l, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} /></Field>
          <Field label="XP"><input type="number" className="input" value={l.xpReward} onChange={(e) => setL({ ...l, xpReward: Number(e.target.value) })} /></Field>
          <Field label="Urutan"><input type="number" className="input" value={l.order} onChange={(e) => setL({ ...l, order: Number(e.target.value) })} /></Field>
        </div>
        <Field label="Lab (opsional)">
          <select className="input" value={l.labImageId} onChange={(e) => setL({ ...l, labImageId: e.target.value })}>
            <option value="">— tanpa lab —</option>
            {images.data?.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
        </Field>
        <Field label="Konten (markdown)"><textarea className="input min-h-[140px]" value={l.content} onChange={(e) => setL({ ...l, content: e.target.value })} /></Field>
        <Field label="Quiz (JSON)"><textarea className="input min-h-[120px] font-mono text-xs" value={l.quiz} onChange={(e) => setL({ ...l, quiz: e.target.value })} /></Field>
        {quizErr && <ErrorBox message={quizErr} />}
        <Button onClick={saveLesson} disabled={!l.pathId}>Buat lesson</Button>
      </Panel>
    </div>
  );
}

// ================= Audit =================
export function AuditTab() {
  const [prefix, setPrefix] = useState('');
  const { data, error, loading } = useApi<{ id: string; action: string; targetType: string | null; targetId: string | null; ip: string | null; meta: unknown; createdAt: string; actor: { username: string } | null }[]>(
    `/admin/audit-logs${prefix ? `?action=${prefix}` : ''}`,
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {['', 'security.', 'auth.', 'moderation.', 'admin.', 'lab.', 'challenge.'].map((p) => (
          <button key={p || 'all'} onClick={() => setPrefix(p)} className={`border px-3 py-1 font-mono text-[11px] uppercase tracking-widest ${prefix === p ? 'border-cy-red bg-cy-red/15 text-white' : 'border-cy-line text-cy-muted'}`}>
            {p || 'semua'}
          </button>
        ))}
      </div>
      {loading && !data && <Spinner />}
      {error && <ErrorBox message={error.message} />}
      <Panel className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <tbody>
            {data?.map((a) => (
              <tr key={a.id} className="border-b border-cy-line/60 align-top">
                <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px] text-cy-dim">{dateTime(a.createdAt)}</td>
                <td className="px-4 py-2">
                  <span className={`flex items-center gap-1 font-mono text-xs ${a.action.startsWith('security.') ? 'text-cy-red' : 'text-cy-text'}`}>
                    {a.action.startsWith('security.') ? <ShieldAlert className="h-3.5 w-3.5" /> : a.action.includes('reject') || a.action.includes('ban') ? <XCircle className="h-3.5 w-3.5 text-cy-muted" /> : <CheckCircle2 className="h-3.5 w-3.5 text-cy-muted" />}
                    {a.action}
                  </span>
                </td>
                <td className="px-4 py-2 font-mono text-xs text-cy-muted">@{a.actor?.username ?? 'system'}</td>
                <td className="px-4 py-2 font-mono text-[11px] text-cy-dim">{a.targetType ? `${a.targetType}:${a.targetId?.slice(0, 10)}` : ''}</td>
                <td className="max-w-xs truncate px-4 py-2 font-mono text-[11px] text-cy-dim">{a.meta ? JSON.stringify(a.meta) : ''}</td>
                <td className="px-4 py-2 font-mono text-[11px] text-cy-dim">{a.ip}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}

// ================= Feedback =================
interface FeedbackItem {
  id: string;
  rating: number;
  message: string | null;
  createdAt: string;
  user: { username: string };
  challenge: { slug: string; title: string } | null;
}

export function FeedbackTab() {
  const { data, error, loading } = useApi<FeedbackItem[]>('/admin/feedback');
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data?.length) return <Empty title="Belum ada feedback" />;
  return (
    <div className="space-y-3">
      {data.map((f) => (
        <Panel key={f.id} className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="red">{'★'.repeat(f.rating)}{'☆'.repeat(5 - f.rating)}</Badge>
            <span className="font-semibold text-white">@{f.user.username}</span>
            <span className="font-mono text-[11px] text-cy-dim">{relTime(f.createdAt)}</span>
            {f.challenge && <span className="font-mono text-[11px] text-cy-dim">· {f.challenge.title}</span>}
          </div>
          {f.message && <p className="text-sm text-cy-muted">{f.message}</p>}
        </Panel>
      ))}
    </div>
  );
}
