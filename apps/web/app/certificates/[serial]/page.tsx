'use client';
import { useParams } from 'next/navigation';
import { BadgeCheck, GraduationCap } from 'lucide-react';
import { Badge, ErrorBox, PageHeader, Panel, Spinner } from '@/components/ui';
import { dateTime } from '@/lib/format';
import { useApi } from '@/lib/hooks';

interface CertVerify {
  serial: string;
  title: string;
  issuedAt: string;
  recipient: string;
  username: string;
  path: { title: string; level: string } | null;
  valid: boolean;
}

export default function CertificateVerifyPage() {
  const { serial } = useParams<{ serial: string }>();
  const { data, error, loading } = useApi<CertVerify>(`/certificates/${serial}`);
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data) return null;
  return (
    <div className="space-y-8">
      <PageHeader kicker="verifikasi publik" title="Sertifikat CTF by Cartlyn" />
      <Panel tag className="mx-auto max-w-xl space-y-6 border-cy-red/60 p-8 text-center">
        <GraduationCap className="mx-auto h-14 w-14 text-cy-red" />
        <div>
          <p className="font-display text-2xl font-black text-white">{data.title}</p>
          {data.path && <p className="mt-1 text-sm text-cy-muted">Learning path: {data.path.title} ({data.path.level})</p>}
        </div>
        <div className="border-t border-cy-line pt-6">
          <p className="label">Diberikan kepada</p>
          <p className="mt-1 text-lg font-semibold text-white">{data.recipient}</p>
          <p className="font-mono text-xs text-cy-dim">@{data.username}</p>
        </div>
        <div className="grid grid-cols-2 gap-4 border-t border-cy-line pt-6 text-left">
          <div>
            <p className="label">Diterbitkan</p>
            <p className="font-mono text-sm text-cy-text">{dateTime(data.issuedAt)}</p>
          </div>
          <div>
            <p className="label">Nomor serial</p>
            <p className="font-mono text-sm text-cy-text">{data.serial}</p>
          </div>
        </div>
        {data.valid && (
          <Badge tone="ok" className="mx-auto flex w-fit items-center gap-1">
            <BadgeCheck className="h-3.5 w-3.5" /> Sertifikat valid
          </Badge>
        )}
      </Panel>
    </div>
  );
}
