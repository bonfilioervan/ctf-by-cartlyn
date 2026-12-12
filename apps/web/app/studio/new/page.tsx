'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { RequireAuth } from '@/components/auth';
import { ChallengeForm, emptyChallenge, toPayload } from '@/components/challenge-form';
import { useToast } from '@/components/toast';
import { PageHeader } from '@/components/ui';
import { apiPost, ApiError } from '@/lib/api';

function Inner() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader kicker="creator studio" title="Challenge baru" />
      <ChallengeForm
        initial={emptyChallenge}
        submitting={busy}
        error={error}
        onSubmit={async (v) => {
          setBusy(true);
          setError(null);
          try {
            await apiPost('/studio/challenges', toPayload(v));
            toast('Draft tersimpan', 'ok');
            router.push('/studio');
          } catch (e) {
            setError((e as ApiError).message);
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

export default function NewChallengePage() {
  return (
    <RequireAuth role="CREATOR">
      <Inner />
    </RequireAuth>
  );
}
