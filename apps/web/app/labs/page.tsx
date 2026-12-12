'use client';
import Link from 'next/link';
import { RequireAuth } from '@/components/auth';
import { LabPanel } from '@/components/lab-panel';
import { Badge, ErrorBox, PageHeader, Panel, Spinner } from '@/components/ui';
import { dateTime } from '@/lib/format';
import { useApi } from '@/lib/hooks';

interface Inst {
  id: string;
  status: string;
  createdAt: string;
  expiresAt: string;
  stoppedAt: string | null;
  error: string | null;
  labImage: { name: string; description: string };
  challenge: { slug: string; title: string } | null;
}
interface Img {
  id: string;
  name: string;
  description: string;
  ttlMinutes: number;
  memoryMb: number;
}

function Inner() {
  const mine = useApi<Inst[]>('/labs/mine');
  const images = useApi<Img[]>('/labs/images');
  if ((mine.loading && !mine.data) || (images.loading && !images.data)) return <Spinner />;
  if (mine.error) return <ErrorBox message={mine.error.message} />;
  return (
    <div className="space-y-8">
      <PageHeader kicker="docker labs" title="Lab Saya">
        Sandbox bebas: jalankan lab mana pun untuk eksplorasi. Maksimal satu lab aktif per akun; lab dihapus otomatis saat waktunya habis.
      </PageHeader>
      <div className="grid gap-6">
        {(images.data ?? []).map((img) => (
          <LabPanel key={img.id} labImageId={img.id} title={img.name} description={`${img.description} (${img.memoryMb} MB RAM)`} ttlMinutes={img.ttlMinutes} />
        ))}
      </div>
      <Panel className="overflow-x-auto p-0">
        <p className="label border-b border-cy-line px-4 py-3">Riwayat instance</p>
        <table className="w-full text-sm">
          <tbody>
            {(mine.data ?? []).map((i) => (
              <tr key={i.id} className="border-b border-cy-line/60">
                <td className="px-4 py-3 font-mono text-white">{i.labImage.name}</td>
                <td className="px-4 py-3">{i.challenge ? <Link href={`/practice/${i.challenge.slug}`} className="text-cy-red hover:underline">{i.challenge.title}</Link> : <span className="text-cy-dim">sandbox</span>}</td>
                <td className="px-4 py-3"><Badge tone={i.status === 'RUNNING' ? 'ok' : i.status === 'ERROR' ? 'red' : 'muted'}>{i.status}</Badge></td>
                <td className="px-4 py-3 font-mono text-xs text-cy-muted">{dateTime(i.createdAt)}</td>
                <td className="px-4 py-3">{i.status === 'RUNNING' && <Link href={`/labs/${i.id}`} className="font-mono text-xs text-cy-red hover:underline">Fullscreen →</Link>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {mine.data?.length === 0 && <p className="p-6 text-center text-sm text-cy-muted">Belum pernah menjalankan lab.</p>}
      </Panel>
    </div>
  );
}

export default function LabsPage() {
  return (
    <RequireAuth>
      <Inner />
    </RequireAuth>
  );
}
