'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { api, apiPost } from '@/lib/api';
import { relTime } from '@/lib/format';

interface Notif {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

/** Lonceng notifikasi in-app dengan polling ringan tiap 60 detik. */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notif[]>([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const d = await api<{ items: Notif[]; unread: number }>('/notifications');
      setItems(d.items);
      setUnread(d.unread);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const markAll = async () => {
    await apiPost('/notifications/read-all').catch(() => undefined);
    setUnread(0);
    setItems((s) => s.map((n) => ({ ...n, read: true })));
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => {
          setOpen((o) => !o);
          if (!open && unread > 0) load();
        }}
        className="relative flex h-8 w-8 items-center justify-center border border-cy-line2 text-cy-muted hover:border-cy-red/60 hover:text-white"
        aria-label="Notifikasi"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex min-w-[16px] items-center justify-center rounded-full bg-cy-red px-1 font-mono text-[9px] font-bold text-black">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 border border-cy-line2 bg-cy-panel shadow-neon">
          <div className="flex items-center justify-between border-b border-cy-line px-3 py-2">
            <span className="label">Notifikasi</span>
            {unread > 0 && (
              <button onClick={markAll} className="font-mono text-[10px] uppercase tracking-widest text-cy-red hover:underline">
                Tandai dibaca
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 && <p className="px-4 py-6 text-center font-mono text-xs text-cy-dim">Belum ada notifikasi</p>}
            {items.map((n) => {
              const inner = (
                <div className={`border-b border-cy-line/60 px-3 py-2.5 ${n.read ? 'opacity-60' : 'bg-cy-red/[0.04]'}`}>
                  <p className="text-sm font-semibold text-white">{n.title}</p>
                  <p className="mt-0.5 text-xs text-cy-muted">{n.body}</p>
                  <p className="mt-1 font-mono text-[10px] text-cy-dim">{relTime(n.createdAt)}</p>
                </div>
              );
              return n.link ? (
                <Link key={n.id} href={n.link} onClick={() => setOpen(false)}>
                  {inner}
                </Link>
              ) : (
                <div key={n.id}>{inner}</div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
