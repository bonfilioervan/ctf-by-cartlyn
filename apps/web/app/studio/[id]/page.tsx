'use client';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { RequireAuth } from '@/components/auth';
import { ChallengeForm, toPayload, type ChallengeFormValue } from '@/components/challenge-form';
import { useToast } from '@/components/toast';
import { ErrorBox, PageHeader, Spinner } from '@/components/ui';
import { apiPut, ApiError } from '@/lib/api';
import { useApi } from '@/lib/hooks';

interface Detail extends Omit<ChallengeFormValue, 'flag' | 'attachmentUrl' | 'labImageId'> {
  id: string;
  status: string;
  attachmentUrl: string | null;
  labImageId: string | null;
  hints: { content: string; cost: number }[];
}

function Inner() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { data, error, loading } = useApi<Detail>(`/studio/challenges/${id}`);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data) return null;
  const initial: ChallengeFormValue = {
    title: data.title,
    description: data.description,
    category: data.category,
    difficulty: data.difficulty,
    points: data.points,
    flag: '',
    dynamicFlag: data.dynamicFlag,
    attachmentUrl: data.attachmentUrl ?? '',
    labImageId: data.labImageId ?? '',
    availableInPractice: data.availableInPractice,
    hints: data.hints.map((h) => ({ content: h.content, cost: h.cost })),
  };
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader kicker={`creator studio · ${data.status}`} title={`Edit: ${data.title}`} />
      <ChallengeForm
        initial={initial}
        isEdit
        submitting={busy}
        error={err}
        onSubmit={async (v) => {
          setBusy(true);
          setErr(null);
          try {
            await apiPut(`/studio/challenges/${id}`, toPayload(v));
            toast('Perubahan disimpan', 'ok');
            router.push('/studio');
          } catch (e) {
            setErr((e as ApiError).message);
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

export default function EditChallengePage() {
  return (
    <RequireAuth role="CREATOR">
      <Inner />
    </RequireAuth>
  );
}
