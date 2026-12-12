'use client';
import clsx from 'clsx';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CheckCircle2, Flag, XCircle } from 'lucide-react';
import { useAuth } from '@/components/auth';
import { LabPanel } from '@/components/lab-panel';
import { Markdown } from '@/components/markdown';
import { useToast } from '@/components/toast';
import { Badge, Button, ErrorBox, LinkButton, Panel, Spinner } from '@/components/ui';
import { apiPost, ApiError } from '@/lib/api';
import { useApi } from '@/lib/hooks';

interface Lesson {
  id: string;
  slug: string;
  title: string;
  content: string;
  xpReward: number;
  completed: boolean;
  path: { slug: string; title: string };
  prev: { slug: string; title: string } | null;
  next: { slug: string; title: string } | null;
  challenge: { slug: string; title: string } | null;
  lab: { id: string; name: string; description: string; ttlMinutes: number } | null;
  questions: { id: string; question: string; options: string[] }[];
}

interface Result {
  passed: boolean;
  xpAwarded: number;
  alreadyCompleted?: boolean;
  results: { questionId: string; correct: boolean; explanation: string | null }[];
}

export default function LessonPage() {
  const { path, lesson } = useParams<{ path: string; lesson: string }>();
  const { user, refresh } = useAuth();
  const toast = useToast();
  const { data, error, loading, reload } = useApi<Lesson>(`/learning/paths/${path}/lessons/${lesson}`);
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setAnswers([]);
    setResult(null);
  }, [lesson]);

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data) return null;

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await apiPost<Result>(`/learning/lessons/${data.id}/complete`, { answers });
      setResult(r);
      if (r.passed && r.xpAwarded > 0) {
        toast(`Lesson selesai! +${r.xpAwarded} XP`, 'ok');
        await refresh();
        reload();
      } else if (!r.passed) toast('Masih ada jawaban yang salah. Coba lagi!', 'error');
    } catch (e) {
      setErr((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  const resultFor = (qid: string) => result?.results.find((r) => r.questionId === qid);
  const allAnswered = data.questions.length === 0 || answers.filter((a) => a !== undefined).length === data.questions.length;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/learn/${data.path.slug}`} className="label hover:text-white">← {data.path.title}</Link>
        <div className="flex items-center gap-2">
          {data.completed && <Badge tone="ok">✓ Selesai</Badge>}
          <Badge tone="red">+{data.xpReward} XP</Badge>
        </div>
      </div>

      <Panel tag className="p-6 md:p-8">
        <Markdown>{data.content}</Markdown>
      </Panel>

      {data.lab && <LabPanel labImageId={data.lab.id} title={data.lab.name} description={data.lab.description} ttlMinutes={data.lab.ttlMinutes} />}

      {data.challenge && (
        <Panel className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm text-cy-text">
            <Flag className="h-4 w-4 text-cy-red" /> Uji kemampuanmu: <b className="text-white">{data.challenge.title}</b>
          </p>
          <LinkButton href={`/practice/${data.challenge.slug}`} variant="outline">Kerjakan challenge</LinkButton>
        </Panel>
      )}

      <Panel>
        <p className="label mb-4">Quiz · jawab semua dengan benar untuk menyelesaikan lesson</p>
        {data.questions.length === 0 && <p className="text-sm text-cy-muted">Lesson ini tidak memiliki quiz.</p>}
        <div className="space-y-6">
          {data.questions.map((q, qi) => {
            const r = resultFor(q.id);
            return (
              <div key={q.id}>
                <p className="mb-3 flex gap-2 font-semibold text-white">
                  <span className="font-mono text-cy-red">{qi + 1}.</span> {q.question}
                  {r && (r.correct ? <CheckCircle2 className="h-5 w-5 text-cy-ok" /> : <XCircle className="h-5 w-5 text-cy-red" />)}
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {q.options.map((o, oi) => (
                    <button
                      key={oi}
                      disabled={data.completed}
                      onClick={() => setAnswers((a) => Object.assign([...a], { [qi]: oi }))}
                      className={clsx(
                        'border px-3 py-2 text-left font-mono text-sm transition',
                        answers[qi] === oi ? 'border-cy-red bg-cy-red/10 text-white shadow-neon' : 'border-cy-line text-cy-text/80 hover:border-cy-red/50',
                        data.completed && 'cursor-default opacity-70',
                      )}
                    >
                      {o}
                    </button>
                  ))}
                </div>
                {r?.explanation && <p className="mt-2 text-sm text-cy-ok">💡 {r.explanation}</p>}
              </div>
            );
          })}
        </div>
        {err && <div className="mt-4"><ErrorBox message={err} /></div>}
        <div className="mt-6">
          {!user ? (
            <p className="text-sm text-cy-muted"><Link href="/login" className="text-cy-red underline">Login</Link> untuk menyimpan progres.</p>
          ) : data.completed ? (
            <p className="font-mono text-sm text-cy-ok">✓ Lesson ini sudah kamu selesaikan.</p>
          ) : (
            <Button onClick={submit} loading={busy} disabled={!allAnswered}>
              {data.questions.length ? 'Periksa jawaban' : 'Tandai selesai'}
            </Button>
          )}
        </div>
      </Panel>

      <div className="flex justify-between gap-3">
        {data.prev ? <LinkButton href={`/learn/${data.path.slug}/${data.prev.slug}`} variant="ghost">← {data.prev.title}</LinkButton> : <span />}
        {data.next && <LinkButton href={`/learn/${data.path.slug}/${data.next.slug}`} variant="outline">{data.next.title} →</LinkButton>}
      </div>
    </div>
  );
}
