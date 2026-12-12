'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { RequireAuth } from '@/components/auth';
import { ChallengeView, type ChallengeDetail } from '@/components/challenge-view';
import { ErrorBox, Spinner } from '@/components/ui';
import { useApi } from '@/lib/hooks';

type CompChallenge = ChallengeDetail & { competition: { id: string; slug: string; title: string } };

function Inner() {
  const { slug, challenge } = useParams<{ slug: string; challenge: string }>();
  const { data, error, loading, reload } = useApi<CompChallenge>(`/competitions/${slug}/challenges/${challenge}`);
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data) return null;
  return (
    <div>
      <Link href={`/competitions/${slug}`} className="label mb-5 inline-block hover:text-white">← {data.competition.title}</Link>
      <ChallengeView
        c={data}
        submitPath={`/competitions/${data.competition.id}/challenges/${data.id}/submit`}
        onSolved={reload}
        pointsLabel="Nilai saat ini (dinamis)"
      />
    </div>
  );
}

export default function CompetitionChallengePage() {
  return (
    <RequireAuth>
      <Inner />
    </RequireAuth>
  );
}
