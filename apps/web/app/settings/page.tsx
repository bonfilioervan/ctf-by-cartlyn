'use client';
import { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { RequireAuth, useAuth } from '@/components/auth';
import { useToast } from '@/components/toast';
import { Badge, Button, ErrorBox, Field, PageHeader, Panel } from '@/components/ui';
import { apiPatch, ApiError } from '@/lib/api';
import { relTime } from '@/lib/format';
import { useApi } from '@/lib/hooks';

interface MyWarning {
  id: string;
  reason: string;
  automatic: boolean;
  createdAt: string;
}

function MyWarnings() {
  const { data } = useApi<MyWarning[]>('/me/warnings');
  if (!data?.length) return null;
  return (
    <Panel className="mt-6 space-y-3">
      <p className="label flex items-center gap-2 text-cy-red"><ShieldAlert className="h-3.5 w-3.5" /> Peringatan ({data.length})</p>
      <ul className="space-y-2">
        {data.map((w) => (
          <li key={w.id} className="border-b border-cy-line pb-2 text-sm">
            <div className="flex items-center gap-2">
              <Badge tone={w.automatic ? 'warn' : 'muted'}>{w.automatic ? 'otomatis' : 'moderator'}</Badge>
              <span className="font-mono text-[11px] text-cy-dim">{relTime(w.createdAt)}</span>
            </div>
            <p className="mt-1 text-cy-muted">{w.reason}</p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Inner() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const profile = useApi<{ bio: string | null }>(user ? `/users/${user.username}` : null);
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [bio, setBio] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profile.data) setBio(profile.data.bio ?? '');
  }, [profile.data]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiPatch('/me', { displayName, username, bio });
      await refresh();
      toast('Profil disimpan', 'ok');
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader kicker="akun" title="Pengaturan profil" />
      <Panel>
        <form onSubmit={save} className="space-y-5">
          <Field label="Email (dari Google)">
            <input className="input opacity-60" value={user?.email ?? ''} disabled />
          </Field>
          <Field label="Nama tampilan">
            <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} minLength={2} maxLength={60} required />
          </Field>
          <Field label="Username" hint="Huruf kecil, angka, underscore. 3–24 karakter.">
            <input className="input" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} pattern="[a-z0-9_]{3,24}" required />
          </Field>
          <Field label="Bio">
            <textarea className="input min-h-[100px]" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={500} />
          </Field>
          {error && <ErrorBox message={error} />}
          <Button type="submit" loading={busy}>Simpan</Button>
        </form>
      </Panel>
      <MyWarnings />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <RequireAuth>
      <Inner />
    </RequireAuth>
  );
}
