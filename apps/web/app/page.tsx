'use client';
import Link from 'next/link';
import { BookOpen, Flag, Shield, Swords, Terminal, Trophy } from 'lucide-react';
import { useAuth } from '@/components/auth';
import { RankBadge } from '@/components/rank';
import { LinkButton, Panel } from '@/components/ui';
import { useApi } from '@/lib/hooks';
import type { RankInfo } from '@/lib/rank';

interface LbEntry {
  position: number;
  username: string;
  displayName: string;
  score: number;
  rank: RankInfo;
}

export default function Home() {
  const { user } = useAuth();
  const lb = useApi<{ entries: LbEntry[] }>('/leaderboard');
  const challenges = useApi<unknown[]>('/challenges');
  const comps = useApi<{ phase: string }[]>('/competitions');

  const modes = [
    { icon: BookOpen, title: 'Learning Mode', href: '/learn', text: 'Learning path terstruktur: materi, quiz, dan lab praktik langsung di browser.' },
    { icon: Flag, title: 'Practice Mode', href: '/practice', text: 'Ratusan flag menunggu. Web, crypto, forensics, reverse, OSINT, Linux.' },
    { icon: Swords, title: 'Competition Mode', href: '/competitions', text: 'Kompetisi jeopardy dengan dynamic scoring, first blood, dan scoreboard freeze.' },
  ];

  return (
    <div className="space-y-20">
      <section className="relative overflow-hidden pt-10 text-center md:pt-16">
        <p className="label mb-5 text-cy-red">{'> '}system online · grid ready</p>
        <h1 className="glitch h-display text-5xl font-black text-white md:text-7xl" data-text="CTF BY CARTLYN">
          CTF <span className="text-cy-red glow-text">BY</span> CARTLYN
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-base text-cy-muted md:text-lg">
          Belajar, berlatih, dan bertarung dalam <span className="text-white">Capture The Flag</span>. Setiap lab berjalan di container Docker terisolasi —
          langsung dari browser kamu.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          {user ? (
            <LinkButton href="/dashboard">Masuk ke dashboard</LinkButton>
          ) : (
            <LinkButton href="/login">Mulai hacking</LinkButton>
          )}
          <LinkButton href="/learn" variant="outline">
            Lihat learning path
          </LinkButton>
        </div>
        <div className="mx-auto mt-14 grid max-w-3xl grid-cols-3 gap-px border border-cy-line bg-cy-line">
          {[
            { k: 'Challenges', v: challenges.data?.length ?? '—' },
            { k: 'Kompetisi aktif', v: comps.data ? comps.data.filter((c) => c.phase === 'RUNNING').length : '—' },
            { k: 'Hackers ranked', v: lb.data?.entries.length ?? '—' },
          ].map((s) => (
            <div key={s.k} className="bg-cy-bg px-4 py-5">
              <p className="font-display text-3xl font-black text-white">{s.v}</p>
              <p className="label mt-1">{s.k}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-3">
        {modes.map((m) => (
          <Link key={m.href} href={m.href}>
            <Panel hover tag className="h-full p-6">
              <m.icon className="mb-5 h-8 w-8 text-cy-red" />
              <h2 className="h-display mb-2 text-lg text-white">{m.title}</h2>
              <p className="text-sm text-cy-muted">{m.text}</p>
            </Panel>
          </Link>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Panel className="p-6">
          <p className="label mb-4 text-cy-red">{'// '}security first</p>
          <h2 className="h-display mb-4 text-xl text-white">Lab aman by design</h2>
          <ul className="space-y-3 text-sm text-cy-muted">
            {[
              [Terminal, 'Terminal web langsung ke container — tanpa SSH, tanpa instalasi.'],
              [Shield, 'Container non-root, capability di-drop, rootfs read-only, no-new-privileges.'],
              [Shield, 'Jaringan internal terisolasi: tanpa internet & tanpa akses antar-lab.'],
              [Flag, 'Flag dinamis per instance — flag sharing terdeteksi otomatis.'],
            ].map(([Icon, text], i) => {
              const I = Icon as typeof Shield;
              return (
                <li key={i} className="flex gap-3">
                  <I className="mt-0.5 h-4 w-4 shrink-0 text-cy-red" />
                  {text as string}
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <p className="label flex items-center gap-2 text-cy-red">
              <Trophy className="h-3.5 w-3.5" /> Top hackers
            </p>
            <Link href="/leaderboard" className="font-mono text-[11px] uppercase tracking-widest text-cy-muted hover:text-white">
              Semua →
            </Link>
          </div>
          <ol className="space-y-2">
            {(lb.data?.entries ?? []).slice(0, 5).map((e) => (
              <li key={e.username} className="flex items-center justify-between border border-cy-line px-3 py-2">
                <span className="flex items-center gap-3">
                  <span className="w-5 font-display text-sm font-bold text-cy-red">{e.position}</span>
                  <Link href={`/profile/${e.username}`} className="font-mono text-sm text-white hover:text-cy-red">
                    {e.username}
                  </Link>
                  <RankBadge rank={e.rank} />
                </span>
                <span className="font-mono text-sm text-cy-muted">{e.score} XP</span>
              </li>
            ))}
          </ol>
        </Panel>
      </section>
    </div>
  );
}
