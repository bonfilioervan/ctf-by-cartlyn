'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { RequireAuth } from '@/components/auth';
import { Badge, Button, ErrorBox, Spinner } from '@/components/ui';
import { apiDelete } from '@/lib/api';
import { duration } from '@/lib/format';
import { useApi, useCountdown } from '@/lib/hooks';

const LabTerminal = dynamic(() => import('@/components/terminal'), { ssr: false });

interface Inst {
  id: string;
  status: string;
  expiresAt: string;
  labImage: { name: string };
  challenge: { slug: string; title: string } | null;
}

function Inner() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, error, loading } = useApi<Inst>(`/labs/${id}`);
  const left = useCountdown(data?.expiresAt);
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data) return null;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/labs" className="label hover:text-white">← Lab saya</Link>
          <h1 className="h-display mt-2 text-xl text-white">{data.labImage.name}</h1>
          {data.challenge && <Link href={`/practice/${data.challenge.slug}`} className="font-mono text-xs text-cy-red hover:underline">↳ {data.challenge.title}</Link>}
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={data.status === 'RUNNING' ? 'ok' : 'muted'}>{data.status}</Badge>
          {left !== null && <Badge tone={left < 300 ? 'red' : 'default'}>{duration(left)}</Badge>}
          {data.status === 'RUNNING' && (
            <Button
              variant="danger"
              onClick={async () => {
                await apiDelete(`/labs/${data.id}`);
                router.push('/labs');
              }}
            >
              Stop lab
            </Button>
          )}
        </div>
      </div>
      {data.status === 'RUNNING' ? <LabTerminal instanceId={data.id} height={600} /> : <ErrorBox message="Lab ini sudah tidak berjalan." />}
    </div>
  );
}

export default function LabFullscreen() {
  return (
    <RequireAuth>
      <Inner />
    </RequireAuth>
  );
}
