'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth';
import { Badge, Button, ErrorBox, Panel, Spinner } from '@/components/ui';
import { apiPost, ApiError } from '@/lib/api';
import { useApi } from '@/lib/hooks';

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function LoginInner() {
  const { user, refresh } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const providers = useApi<{ google: boolean; devLogin: boolean }>('/auth/providers');
  const devUsers = useApi<{ username: string; displayName: string; role: string; xp: number }[]>(providers.data?.devLogin ? '/auth/dev/users' : null);
  const [busy, setBusy] = useState<string | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(params.get('error'));

  useEffect(() => {
    if (user) router.replace('/dashboard');
  }, [user, router]);

  const devLogin = async (username: string) => {
    setBusy(username);
    setError(null);
    try {
      await apiPost('/auth/dev/login', { username });
      await refresh();
      router.push('/dashboard');
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusy(null);
    }
  };

  const passwordLogin = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('password');
    setError(null);
    try {
      await apiPost('/auth/login', { identifier: identifier.trim(), password });
      await refresh();
      router.push('/dashboard');
    } catch (err) {
      setError((err as ApiError).message || 'Login gagal');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto grid max-w-4xl gap-6 py-6 md:grid-cols-2">
      <Panel tag className="p-8">
        <p className="label mb-3 text-cy-red">{'// '}authenticate</p>
        <h1 className="h-display mb-2 text-2xl text-white">Login</h1>
        <p className="mb-8 text-sm text-cy-muted">Masuk dengan akun Google untuk menyimpan progres, XP, dan rank kamu.</p>
        {error && <div className="mb-4"><ErrorBox message={error} /></div>}
        {providers.loading ? (
          <Spinner />
        ) : providers.data?.google ? (
          <a
            href="/api/auth/google"
            className="flex w-full items-center justify-center gap-3 border border-white/20 bg-white px-4 py-3 font-mono text-sm font-semibold text-black transition hover:shadow-neon-lg"
          >
            <GoogleIcon /> Lanjutkan dengan Google
          </a>
        ) : (
          <div className="border border-cy-line2 p-4 text-sm text-cy-muted">
            Google OAuth belum dikonfigurasi. Isi <code className="text-cy-red">GOOGLE_CLIENT_ID</code> dan <code className="text-cy-red">GOOGLE_CLIENT_SECRET</code> di{' '}
            <code>apps/api/.env</code> (lihat README).
          </div>
        )}
        <p className="mt-6 font-mono text-[11px] leading-5 text-cy-dim">
          Sesi memakai cookie httpOnly + refresh token rotation.
        </p>

        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-cy-line" />
          <span className="font-mono text-[11px] uppercase text-cy-dim">atau</span>
          <div className="h-px flex-1 bg-cy-line" />
        </div>

        <form onSubmit={passwordLogin} className="space-y-3">
          <input
            type="text"
            required
            placeholder="Username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            className="w-full border border-cy-line bg-black/50 px-3 py-2 font-mono text-sm text-white placeholder:text-cy-dim focus:border-cy-red focus:outline-none"
          />
          <input
            type="password"
            required
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full border border-cy-line bg-black/50 px-3 py-2 font-mono text-sm text-white placeholder:text-cy-dim focus:border-cy-red focus:outline-none"
          />
          <Button type="submit" disabled={busy !== null} className="w-full justify-center py-2.5">
            {busy === 'password' ? 'Masuk...' : 'Login dengan Password'}
          </Button>
        </form>

        <p className="mt-5 text-center font-mono text-xs text-cy-muted">
          Pendatang baru?{' '}
          <Link href="/signup" className="text-cy-red hover:underline">
            Daftar akun di sini
          </Link>
        </p>
      </Panel>

      {providers.data?.devLogin && (
        <Panel className="p-8">
          <div className="mb-3 flex items-center gap-2">
            <p className="label text-cy-warn">{'// '}development login</p>
            <Badge tone="warn">DEV ONLY</Badge>
          </div>
          <p className="mb-5 text-sm text-cy-muted">Login cepat sebagai akun seed untuk mencoba setiap role. Otomatis nonaktif di production.</p>
          <div className="space-y-2">
            {(devUsers.data ?? []).map((u) => (
              <button
                key={u.username}
                onClick={() => devLogin(u.username)}
                disabled={busy !== null}
                className="flex w-full items-center justify-between border border-cy-line px-3 py-2 text-left transition hover:border-cy-red/60 hover:bg-cy-red/5 disabled:opacity-50"
              >
                <span>
                  <span className="block font-mono text-sm text-white">{u.username}</span>
                  <span className="block text-xs text-cy-dim">{u.displayName}</span>
                </span>
                <span className="flex items-center gap-2">
                  <Badge tone={u.role === 'USER' ? 'muted' : 'red'}>{u.role}</Badge>
                  {busy === u.username && <span className="font-mono text-xs text-cy-red">...</span>}
                </span>
              </button>
            ))}
          </div>
          <div className="mt-4">
            <Button variant="ghost" onClick={() => devUsers.reload()}>
              Muat ulang daftar
            </Button>
          </div>
        </Panel>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <LoginInner />
    </Suspense>
  );
}
