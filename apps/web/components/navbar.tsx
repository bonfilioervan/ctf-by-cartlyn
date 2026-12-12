'use client';
import clsx from 'clsx';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Award, GraduationCap, LogOut, Menu, Settings, Shield, Terminal as TermIcon, User, X } from 'lucide-react';
import { hasRole } from '@/lib/format';
import { useAuth } from './auth';
import { NotificationBell } from './notification-bell';
import { Avatar } from './ui';

const MAIN = [
  { href: '/dashboard', label: 'Dashboard', auth: true },
  { href: '/learn', label: 'Learn' },
  { href: '/practice', label: 'Practice' },
  { href: '/competitions', label: 'Compete' },
  { href: '/leaderboard', label: 'Leaderboard' },
  { href: '/community', label: 'Community' },
];

export function Logo() {
  return (
    <Link href="/" className="group flex items-center gap-2">
      <span className="relative flex h-8 w-8 items-center justify-center border border-cy-red bg-cy-red/10 shadow-neon">
        <span className="font-display text-sm font-black text-cy-red">C</span>
        <span className="absolute -right-1 -top-1 h-2 w-2 bg-cy-red animate-pulseRed" />
      </span>
      <span className="leading-none">
        <span className="block font-display text-[13px] font-black tracking-[0.25em] text-white">CTF</span>
        <span className="block font-mono text-[9px] uppercase tracking-[0.3em] text-cy-red">by Cartlyn</span>
      </span>
    </Link>
  );
}

export function Navbar() {
  const { user, logout, loading } = useAuth();
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);

  const items = MAIN.filter((i) => !i.auth || user);
  const staff = [
    ...(hasRole(user?.role, 'CREATOR') ? [{ href: '/studio', label: 'Studio' }] : []),
    ...(hasRole(user?.role, 'MODERATOR') ? [{ href: '/moderation', label: 'Moderasi' }] : []),
    ...(hasRole(user?.role, 'ADMIN') ? [{ href: '/admin', label: 'Admin' }] : []),
  ];

  const navLink = (href: string, label: string) => {
    const active = path === href || path.startsWith(href + '/');
    return (
      <Link
        key={href}
        href={href}
        onClick={() => setOpen(false)}
        className={clsx(
          'relative px-3 py-2 font-mono text-[11px] uppercase tracking-[0.2em] transition',
          active ? 'text-white' : 'text-cy-muted hover:text-white',
        )}
      >
        {label}
        {active && <span className="absolute inset-x-3 -bottom-[13px] h-[2px] bg-cy-red shadow-neon" />}
      </Link>
    );
  };

  return (
    <header className="sticky top-0 z-50 border-b border-cy-line bg-black/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4">
        <Logo />
        <nav className="hidden flex-1 items-center lg:flex">
          {items.map((i) => navLink(i.href, i.label))}
          {staff.length > 0 && <span className="mx-2 h-4 w-px bg-cy-line2" />}
          {staff.map((i) => navLink(i.href, i.label))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          {!loading && !user && (
            <Link href="/login" className="border border-cy-red px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-cy-red hover:bg-cy-red hover:text-black">
              Login
            </Link>
          )}
          {user && <NotificationBell />}
          {user && (
            <div className="relative">
              <button onClick={() => setMenu((m) => !m)} className="flex items-center gap-2 border border-cy-line2 px-2 py-1 hover:border-cy-red/60">
                <Avatar name={user.displayName} url={user.avatarUrl} size={26} />
                <span className="hidden text-left sm:block">
                  <span className="block font-mono text-xs text-white">{user.username}</span>
                  <span className="block font-mono text-[10px]" style={{ color: user.rank.color }}>
                    {user.rank.name} · {user.totalXp} XP
                  </span>
                </span>
              </button>
              {menu && (
                <div className="absolute right-0 mt-2 w-52 border border-cy-line2 bg-cy-panel shadow-neon" onMouseLeave={() => setMenu(false)}>
                  {[
                    { href: `/profile/${user.username}`, label: 'Profil', icon: User },
                    { href: '/me/achievements', label: 'Achievement', icon: Award },
                    { href: '/me/certificates', label: 'Sertifikat', icon: GraduationCap },
                    { href: '/labs', label: 'Lab Saya', icon: TermIcon },
                    { href: '/settings', label: 'Pengaturan', icon: Settings },
                  ].map((m) => (
                    <Link key={m.href} href={m.href} onClick={() => setMenu(false)} className="flex items-center gap-2 px-4 py-2.5 font-mono text-xs text-cy-text hover:bg-cy-red/10">
                      <m.icon className="h-3.5 w-3.5 text-cy-red" /> {m.label}
                    </Link>
                  ))}
                  <div className="flex items-center gap-2 border-t border-cy-line px-4 py-2 font-mono text-[10px] uppercase tracking-widest text-cy-dim">
                    <Shield className="h-3 w-3" /> {user.role}
                  </div>
                  <button
                    onClick={async () => {
                      setMenu(false);
                      await logout();
                      router.push('/');
                    }}
                    className="flex w-full items-center gap-2 border-t border-cy-line px-4 py-2.5 font-mono text-xs text-red-300 hover:bg-red-950/50"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Logout
                  </button>
                </div>
              )}
            </div>
          )}
          <button className="lg:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <nav className="flex flex-col border-t border-cy-line bg-black/95 px-2 py-3 lg:hidden">
          {[...items, ...staff].map((i) => navLink(i.href, i.label))}
        </nav>
      )}
    </header>
  );
}
