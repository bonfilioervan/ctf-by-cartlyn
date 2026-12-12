'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Clock, Cpu, Play, Plus, Square, TerminalSquare } from 'lucide-react';
import { api, apiDelete, apiPost, ApiError } from '@/lib/api';
import { duration } from '@/lib/format';
import { useCountdown } from '@/lib/hooks';
import { useAuth } from './auth';
import { useToast } from './toast';
import { Badge, Button, ErrorBox, Panel } from './ui';

const LabTerminal = dynamic(() => import('./terminal'), { ssr: false });

interface LabInstance {
  id: string;
  status: 'STARTING' | 'RUNNING' | 'STOPPED' | 'EXPIRED' | 'ERROR';
  expiresAt: string;
  labImage: { name: string; description: string };
  challenge: { slug: string; title: string } | null;
  labImageId?: string;
  challengeId?: string | null;
}

/** Panel kontrol lab: start/stop/extend + terminal web terintegrasi. */
export function LabPanel({
  labImageId,
  challengeId,
  title,
  description,
  ttlMinutes,
}: {
  labImageId: string;
  challengeId?: string;
  title: string;
  description?: string;
  ttlMinutes?: number;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const [active, setActive] = useState<LabInstance | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<{ enabled: boolean; dockerOnline: boolean } | null>(null);
  const left = useCountdown(active?.expiresAt);

  const load = useCallback(async () => {
    if (!user) return;
    const [mine, st] = await Promise.all([
      api<(LabInstance & { labImage: { name: string } })[]>('/labs/mine'),
      api<{ enabled: boolean; dockerOnline: boolean }>('/labs/status'),
    ]);
    setStatus(st);
    setActive(mine.find((m) => m.status === 'RUNNING' || m.status === 'STARTING') ?? null);
  }, [user]);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  useEffect(() => {
    if (left === 0 && active) load().catch(() => undefined);
  }, [left, active, load]);

  if (!user) {
    return (
      <Panel>
        <p className="label mb-2">Docker Lab</p>
        <p className="text-sm text-cy-muted">
          <Link href="/login" className="text-cy-red underline">Login</Link> untuk menjalankan lab {title}.
        </p>
      </Panel>
    );
  }

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const inst = await apiPost<LabInstance>('/labs', { labImageId, challengeId });
      setActive(inst);
      toast('Lab berjalan. Terminal siap.', 'ok');
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };
  const stop = async () => {
    if (!active) return;
    setBusy(true);
    try {
      await apiDelete(`/labs/${active.id}`);
      setActive(null);
      toast('Lab dihentikan & dihapus.', 'info');
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };
  const extend = async () => {
    if (!active) return;
    try {
      const r = await apiPost<{ expiresAt: string }>(`/labs/${active.id}/extend`);
      setActive({ ...active, expiresAt: r.expiresAt });
      toast('Waktu lab diperpanjang.', 'ok');
    } catch (e) {
      toast((e as ApiError).message, 'error');
    }
  };

  const otherLab = Boolean(active && active.labImageId !== labImageId);
  const own = active && !otherLab ? active : null;

  return (
    <Panel tag className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="label mb-1 flex items-center gap-2 text-cy-red">
            <TerminalSquare className="h-3.5 w-3.5" /> Docker Lab
          </p>
          <h3 className="h-display text-base text-white">{title}</h3>
          {description && <p className="mt-1 max-w-xl text-sm text-cy-muted">{description}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {own ? (
            <>
              <Badge tone="ok">● {own.status}</Badge>
              <Badge tone={left !== null && left < 300 ? 'red' : 'default'}>
                <Clock className="h-3 w-3" /> {left !== null ? duration(left) : '--'}
              </Badge>
              <Button variant="ghost" onClick={extend} disabled={busy}>
                <Plus className="h-3.5 w-3.5" /> Waktu
              </Button>
              <Button variant="danger" onClick={stop} loading={busy}>
                <Square className="h-3.5 w-3.5" /> Stop
              </Button>
            </>
          ) : (
            <Button onClick={start} loading={busy} disabled={otherLab || (status ? !status.enabled || !status.dockerOnline : false)}>
              <Play className="h-3.5 w-3.5" /> Start Lab
            </Button>
          )}
        </div>
      </div>
      {!own && (
        <p className="flex items-center gap-2 font-mono text-xs text-cy-dim">
          <Cpu className="h-3.5 w-3.5" /> Container terisolasi · non-root · tanpa internet · auto-hapus{ttlMinutes ? ` setelah ${ttlMinutes} menit` : ''}
        </p>
      )}
      {status && (!status.enabled || !status.dockerOnline) && !own && (
        <ErrorBox message={!status.enabled ? 'Fitur lab dinonaktifkan oleh admin.' : 'Docker daemon tidak tersedia di server. Hubungi admin.'} />
      )}
      {error && <ErrorBox message={error} />}
      {otherLab && (
        <p className="text-sm text-cy-warn">
          Kamu sedang menjalankan lab <b>{active!.labImage.name}</b>. Hentikan dulu (di <Link href={`/labs/${active!.id}`} className="underline">halaman lab</Link>) untuk memulai lab ini.
        </p>
      )}
      {own?.status === 'RUNNING' && <LabTerminal instanceId={own.id} />}
    </Panel>
  );
}
