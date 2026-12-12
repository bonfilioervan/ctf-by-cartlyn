'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ChallengeView, type ChallengeDetail } from '@/components/challenge-view';
import { ErrorBox, Spinner } from '@/components/ui';
import { useApi } from '@/lib/hooks';

export default function PracticeChallengePage() {
  const { slug } = useParams<{ slug: string }>();
  const { data, error, loading, reload } = useApi<ChallengeDetail>(`/challenges/${slug}`);
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data) return null;
  return (
    <div>
      <Link href="/practice" className="label mb-5 inline-block hover:text-white">← Semua challenge</Link>
      <ChallengeView c={data} submitPath={`/challenges/${data.id}/submit`} onSolved={reload} />
    </div>
  );
}
