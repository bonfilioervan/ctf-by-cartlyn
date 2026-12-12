'use client';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, apiPost } from '@/lib/api';
import { hasRole, type Role } from '@/lib/format';
import type { RankInfo } from '@/lib/rank';
import { ErrorBox, LinkButton, Spinner } from './ui';

export interface Me {
  id: string;
  email: string;
  username: string;
  displayName: string;
  role: Role;
  xp: number; // practice XP
  learningXp: number;
  competitionXp: number;
  totalXp: number;
  avatarUrl: string | null;
  rank: RankInfo;
}

interface AuthCtx {
  user: Me | null;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>({ user: null, loading: true, refresh: async () => undefined, logout: async () => undefined });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      let res = await api<{ user: Me | null }>('/auth/me');
      if (!res.user) {
        // access token mungkin kedaluwarsa → coba refresh sekali
        const ok = await fetch('/api/auth/refresh', { method: 'POST' }).then((r) => r.ok).catch(() => false);
        if (ok) res = await api<{ user: Me | null }>('/auth/me');
      }
      setUser(res.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await apiPost('/auth/logout').catch(() => undefined);
    setUser(null);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return <Ctx.Provider value={{ user, loading, refresh, logout }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

/** Pembungkus halaman yang membutuhkan login (dan opsional role minimum). Otorisasi sesungguhnya tetap di API. */
export function RequireAuth({ children, role }: { children: ReactNode; role?: Role }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);
  if (loading || !user) return <Spinner label="Memeriksa sesi..." />;
  if (role && !hasRole(user.role, role)) {
    return (
      <div className="mx-auto max-w-xl space-y-4 py-16">
        <ErrorBox message={`Akses ditolak. Halaman ini membutuhkan role ${role}.`} />
        <LinkButton href="/dashboard" variant="outline">
          Kembali ke dashboard
        </LinkButton>
      </div>
    );
  }
  return <>{children}</>;
}
