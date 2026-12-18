"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, quizApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/components/providers/I18nProvider";
import type { QuizDetail } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";

export default function QuizDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { t, locale } = useI18n();
  const router = useRouter();
  const [quiz, setQuiz] = useState<QuizDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      setQuiz(await quizApi.get(slug));
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setNotFound(true);
      else setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [slug, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function start() {
    setStarting(true);
    setStartError(null);
    try {
      const attempt = await quizApi.start(slug);
      router.push(`/quizzes/attempts/${attempt.id}`);
    } catch (err) {
      setStartError(describeApiError(err, t));
      setStarting(false);
    }
  }

  if (loading) {
    return <div className="flex justify-center py-20 text-charcoal" role="status"><Spinner /></div>;
  }

  if (notFound) {
    return <EmptyState title={t.quiz.detail.notFound} body={t.quiz.detail.notFoundBody} action={<Button href="/quizzes" size="sm" variant="secondary">{t.quiz.attempt.backToQuizzes}</Button>} />;
  }

  if (error || !quiz) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="error">{error ?? t.common.error}</Alert>
        <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
      </div>
    );
  }

  const attemptsLeft = quiz.maxAttempts === null ? null : Math.max(0, quiz.maxAttempts - quiz.mySubmittedAttempts);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t.quiz.title}</p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{quiz.title}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {quiz.category && <Badge tone="outline">{quiz.category.name}</Badge>}
            <Badge tone={quiz.status === "published" ? "dark" : "outline"}>
              {quiz.status === "published" ? t.academy.card.published : t.academy.card.draft}
            </Badge>
            {quiz.isAvailable ? <Badge tone="dark">{t.quiz.catalog.open}</Badge> : <Badge>{quiz.availabilityState === "not_yet" ? t.quiz.catalog.notYet : t.quiz.catalog.closed}</Badge>}
          </div>
        </div>
        <Button href="/quizzes" variant="secondary" size="sm">{t.quiz.attempt.backToQuizzes}</Button>
      </div>

      {startError && <Alert tone="error">{startError}</Alert>}
      {quiz.status !== "published" && <Alert tone="neutral">{t.quiz.detail.draftNote}</Alert>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card>
            <p className="eyebrow">{t.quiz.detail.overview}</p>
            {quiz.description && <p className="mt-3 whitespace-pre-wrap text-[13.5px] leading-7 text-charcoal/75">{quiz.description}</p>}
            <p className="mt-4 rounded-xl border border-hairline bg-soft/60 px-4 py-3 text-[12.5px] leading-6 text-charcoal/70">{t.quiz.detail.rulesNote}</p>
          </Card>

          <Card>
            <p className="eyebrow">{t.quiz.detail.instructions}</p>
            <dl className="mt-4 grid gap-4 text-[13px] sm:grid-cols-2">
              <div className="flex items-center justify-between gap-2 border-b border-hairline pb-2">
                <dt className="text-muted">{t.quiz.detail.questionCount}</dt>
                <dd className="font-medium text-ink ltr-numeric">{quiz.questions.length}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-hairline pb-2">
                <dt className="text-muted">{t.quiz.detail.passedScore}</dt>
                <dd className="font-medium text-ink ltr-numeric">{quiz.passScore}%</dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-hairline pb-2">
                <dt className="text-muted">{t.quiz.detail.timeLimit}</dt>
                <dd className="font-medium text-ink ltr-numeric">{quiz.timeLimitMinutes ? `${quiz.timeLimitMinutes} ${t.common.minutes}` : t.quiz.catalog.noLimit}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-hairline pb-2">
                <dt className="text-muted">{t.quiz.detail.maxAttempts}</dt>
                <dd className="font-medium text-ink ltr-numeric">{quiz.maxAttempts ?? t.quiz.detail.unlimited}</dd>
              </div>
              {quiz.availableFrom && (
                <div className="flex items-center justify-between gap-2 border-b border-hairline pb-2">
                  <dt className="text-muted">{t.quiz.detail.from}</dt>
                  <dd className="font-medium text-ink">{formatDateTime(quiz.availableFrom, locale)}</dd>
                </div>
              )}
              {quiz.availableUntil && (
                <div className="flex items-center justify-between gap-2 border-b border-hairline pb-2">
                  <dt className="text-muted">{t.quiz.detail.until}</dt>
                  <dd className="font-medium text-ink">{formatDateTime(quiz.availableUntil, locale)}</dd>
                </div>
              )}
            </dl>
            <ol className="mt-4 flex flex-col gap-2">
              {quiz.questions.map((question, index) => (
                <li key={question.id} className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-soft/30 px-3 py-2">
                  <span className="min-w-0 truncate text-[13px] text-charcoal"><span className="me-2 text-muted ltr-numeric">{index + 1}.</span>{question.question}</span>
                  <Badge tone="outline" className="shrink-0 ltr-numeric">{question.points} {t.common.points}</Badge>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <aside className="flex flex-col gap-5">
          <Card>
            {!quiz.isAvailable && quiz.status === "published" && <Alert tone="neutral" className="mb-4">{t.quiz.detail.unavailableNote}</Alert>}
            {quiz.isAvailable && (
              <Button type="button" onClick={() => void start()} disabled={starting || attemptsLeft === 0} className="w-full">
                {starting ? <Spinner /> : null}
                {starting ? t.quiz.detail.starting : t.quiz.detail.start}
              </Button>
            )}
            {quiz.mySubmittedAttempts > 0 && (
              <p className="mt-3 text-center text-[12px] text-muted ltr-numeric">
                {t.quiz.detail.myAttempts}: {quiz.mySubmittedAttempts}
              </p>
            )}
            {attemptsLeft === 0 && <p className="mt-3 text-[12px] text-charcoal/70">{t.quiz.errors.maxAttempts}</p>}
            {quiz.canManage && (
              <Link href={`/quizzes/manage/${quiz.id}`} className="mt-4 inline-flex w-full justify-center text-[13px] font-medium text-ink underline-offset-4 hover:underline">
                {t.quiz.manage.editQuiz}
              </Link>
            )}
          </Card>
          <Link href="/quizzes/history" className="text-center text-[13px] font-medium text-charcoal underline-offset-4 hover:underline">{t.quiz.attempt.viewHistory}</Link>
        </aside>
      </div>
    </div>
  );
}
