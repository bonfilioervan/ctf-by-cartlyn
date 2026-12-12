'use client';
import Link from 'next/link';
import { GraduationCap } from 'lucide-react';
import { RequireAuth } from '@/components/auth';
import { Empty, ErrorBox, PageHeader, Panel, Spinner } from '@/components/ui';
import { dateTime } from '@/lib/format';
import { useApi } from '@/lib/hooks';

interface MyCertificate {
  serial: string;
  title: string;
  issuedAt: string;
  path: { slug: string; title: string; level: string } | null;
}

function Inner() {
  const { data, error, loading } = useApi<MyCertificate[]>('/me/certificates');
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data) return null;
  return (
    <div className="space-y-8">
      <PageHeader kicker="credentials" title="Sertifikat Saya">
        Sertifikat diterbitkan otomatis saat kamu menuntaskan seluruh lesson sebuah learning path. Setiap sertifikat punya nomor serial yang bisa diverifikasi publik.
      </PageHeader>
      {data.length === 0 ? (
        <Empty title="Belum ada sertifikat">Selesaikan seluruh lesson di sebuah learning path untuk mendapatkan sertifikat pertamamu.</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {data.map((c) => (
            <Link key={c.serial} href={`/certificates/${c.serial}`} className="block">
              <Panel tag className="space-y-3 p-6 transition hover:border-cy-red/60">
                <div className="flex items-center gap-3">
                  <GraduationCap className="h-8 w-8 text-cy-red" />
                  <div>
                    <p className="font-display font-bold text-white">{c.title}</p>
                    <p className="font-mono text-[11px] text-cy-dim">diterbitkan {dateTime(c.issuedAt)}</p>
                  </div>
                </div>
                <p className="font-mono text-xs text-cy-muted">Serial: {c.serial}</p>
              </Panel>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CertificatesPage() {
  return (
    <RequireAuth>
      <Inner />
    </RequireAuth>
  );
}
