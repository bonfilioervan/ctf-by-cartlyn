'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth';
import { Button, ErrorBox, Panel } from '@/components/ui';
import { apiPost, ApiError } from '@/lib/api';

export default function SignupPage() {
  const { user, refresh } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) router.replace('/dashboard');
  }, [user, router]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Konfirmasi password tidak cocok');
      return;
    }

    setBusy(true);
    try {
      await apiPost('/auth/register', {
        username: username.trim().toLowerCase(),
        password,
      });
      await refresh();
      router.push('/dashboard');
    } catch (err) {
      setError((err as ApiError).message || 'Pendaftaran gagal');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <Panel tag className="p-8">
        <p className="label mb-3 text-cy-red">{'// '}register</p>
        <h1 className="h-display mb-2 text-2xl text-white">Sign Up</h1>
        <p className="mb-6 text-sm text-cy-muted">
          Cukup masukkan username dan password untuk langsung mulai bermain.
        </p>

        {error && (
          <div className="mb-4">
            <ErrorBox message={error} />
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label htmlFor="username" className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-cy-muted">
              Username
            </label>
            <input
              id="username"
              type="text"
              required
              minLength={3}
              maxLength={30}
              pattern="[a-z0-9_]+"
              placeholder="hacker_baru"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full border border-cy-line bg-black/50 px-3 py-2.5 font-mono text-sm text-white placeholder:text-cy-dim focus:border-cy-red focus:outline-none"
            />
            <p className="mt-1 font-mono text-[11px] text-cy-dim">Huruf kecil, angka, dan underscore (_) saja.</p>
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-cy-muted">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={8}
              maxLength={100}
              placeholder="Minimal 8 karakter"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-cy-line bg-black/50 px-3 py-2.5 font-mono text-sm text-white placeholder:text-cy-dim focus:border-cy-red focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="confirmPassword" className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-cy-muted">
              Konfirmasi Password
            </label>
            <input
              id="confirmPassword"
              type="password"
              required
              minLength={8}
              maxLength={100}
              placeholder="Ulangi password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full border border-cy-line bg-black/50 px-3 py-2.5 font-mono text-sm text-white placeholder:text-cy-dim focus:border-cy-red focus:outline-none"
            />
          </div>

          <Button type="submit" disabled={busy} className="w-full justify-center py-3">
            {busy ? 'Mendaftarkan...' : 'Buat Akun'}
          </Button>
        </form>

        <p className="mt-6 text-center font-mono text-xs text-cy-muted">
          Sudah punya akun?{' '}
          <Link href="/login" className="text-cy-red hover:underline">
            Sign in di sini
          </Link>
        </p>
      </Panel>
    </div>
  );
}
