'use client';
import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import '@xterm/xterm/css/xterm.css';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:4000';

/** Terminal web: xterm.js ↔ socket.io (namespace /terminal) ↔ docker exec TTY. */
export default function LabTerminal({ instanceId, height = 420 }: { instanceId: string; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'connecting' | 'open' | 'closed' | 'error'>('connecting');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    let disposed = false;
    let socket: Socket | null = null;
    let cleanup = () => undefined as void;

    (async () => {
      const [{ Terminal }, { FitAddon }] = await Promise.all([import('@xterm/xterm'), import('@xterm/addon-fit')]);
      if (disposed || !ref.current) return;
      const term = new Terminal({
        cursorBlink: true,
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: 13,
        scrollback: 3000,
        theme: {
          background: '#050506',
          foreground: '#ececef',
          cursor: '#ff1f3d',
          cursorAccent: '#050506',
          selectionBackground: '#ff1f3d55',
          red: '#ff1f3d',
          brightRed: '#ff4d6d',
          green: '#2ee59d',
          yellow: '#ffb020',
          blue: '#60a5fa',
          magenta: '#f472b6',
          cyan: '#67e8f9',
        },
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(ref.current);
      fit.fit();
      term.writeln('\x1b[31m[cartlyn]\x1b[0m menghubungkan ke lab...');

      socket = io(`${WS_URL}/terminal`, { transports: ['websocket'], withCredentials: true, reconnection: false });
      socket.on('connect', () => {
        socket!.emit('term:open', { instanceId, cols: term.cols, rows: term.rows }, (ack: { ok: boolean; error?: string }) => {
          if (ack?.ok) {
            setStatus('open');
            term.focus();
          } else {
            setStatus('error');
            setMsg(ack?.error ?? 'Gagal membuka terminal');
            term.writeln(`\r\n\x1b[31m[error]\x1b[0m ${ack?.error ?? 'Gagal membuka terminal'}`);
          }
        });
      });
      socket.on('connect_error', (e) => {
        setStatus('error');
        setMsg(e.message);
        term.writeln(`\r\n\x1b[31m[error]\x1b[0m ${e.message}`);
      });
      socket.on('term:data', (d: string) => term.write(d));
      socket.on('term:exit', (m: string) => {
        setStatus('closed');
        setMsg(m);
        term.writeln(`\r\n\x1b[31m[cartlyn]\x1b[0m ${m}`);
      });
      socket.on('term:error', (m: string) => term.writeln(`\r\n\x1b[31m[error]\x1b[0m ${m}`));
      socket.on('disconnect', () => setStatus((s) => (s === 'open' ? 'closed' : s)));

      const dataSub = term.onData((d) => socket?.emit('term:input', d));
      const onResize = () => {
        fit.fit();
        socket?.emit('term:resize', { cols: term.cols, rows: term.rows });
      };
      const ro = new ResizeObserver(onResize);
      ro.observe(ref.current);

      cleanup = () => {
        ro.disconnect();
        dataSub.dispose();
        socket?.emit('term:close');
        socket?.close();
        term.dispose();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [instanceId]);

  return (
    <div className="border border-cy-line2 bg-[#050506]">
      <div className="flex items-center justify-between border-b border-cy-line px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest text-cy-muted">
        <span className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-cy-red" />
          <span className="h-2 w-2 rounded-full bg-amber-500/70" />
          <span className="h-2 w-2 rounded-full bg-emerald-500/70" />
          <span className="ml-2">ctf@cartlyn</span>
        </span>
        <span className={status === 'open' ? 'text-cy-ok' : status === 'connecting' ? 'text-cy-warn' : 'text-cy-red'}>
          {status === 'open' ? '● connected' : status === 'connecting' ? '○ connecting' : `✕ ${msg || status}`}
        </span>
      </div>
      <div ref={ref} style={{ height }} />
    </div>
  );
}
