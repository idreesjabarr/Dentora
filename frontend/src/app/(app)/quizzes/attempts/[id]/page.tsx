"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import { ApiError, quizApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/components/providers/I18nProvider";
import type { Attempt } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { CheckIcon } from "@/components/dashboard/icons";
import { cn } from "@/lib/cn";

export default function QuizAttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const attemptId = Number(id);
  const { t, locale } = useI18n();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number[]>>({});
  const [remaining, setRemaining] = useState<number | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const autoSubmitted = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const result = await quizApi.attempt(attemptId);
      setAttempt(result);
      if (result.status === "submitted") {
        const initial: Record<number, number[]> = {};
        result.questions.forEach((question) => {
          initial[question.id] = question.selectedOptionIds ?? [];
        });
        setAnswers(initial);
      }
      setRemaining(result.remainingSeconds ?? null);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.status === 404)) setNotFound(true);
      else setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [attemptId, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const submit = useCallback(async () => {
    if (!attempt || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    setConfirmOpen(false);
    try {
      const payload = attempt.questions.map((question) => ({
        question_id: question.id,
        option_ids: answers[question.id] ?? [],
      }));
      const graded = await quizApi.submit(attempt.id, payload);
      setAttempt(graded);
      const initial: Record<number, number[]> = {};
      graded.questions.forEach((question) => {
        initial[question.id] = question.selectedOptionIds ?? [];
      });
      setAnswers(initial);
      setRemaining(null);
    } catch (err) {
      setSubmitError(describeApiError(err, t));
    } finally {
      setSubmitting(false);
    }
  }, [answers, attempt, submitting, t]);

  useEffect(() => {
    if (!attempt || attempt.status !== "in_progress" || remaining === null) return;
    if (remaining <= 0) {
      if (!autoSubmitted.current) {
        autoSubmitted.current = true;
        void submit();
      }
      return;
    }
    const timer = window.setTimeout(() => setRemaining((value) => (value === null ? null : Math.max(0, value - 1))), 1000);
    return () => window.clearTimeout(timer);
  }, [attempt, remaining, submit]);

  function toggleOption(questionId: number, optionId: number, type: "single" | "multiple") {
    setAnswers((current) => {
      const selected = current[questionId] ?? [];
      if (type === "single") {
        return { ...current, [questionId]: selected.includes(optionId) ? [] : [optionId] };
      }
      return { ...current, [questionId]: selected.includes(optionId) ? selected.filter((value) => value !== optionId) : [...selected, optionId] };
    });
  }

  if (loading) {
    return <div className="flex justify-center py-20 text-charcoal" role="status"><Spinner /></div>;
  }

  if (notFound) {
    return <EmptyState title={t.quiz.attempt.notFound} body={t.quiz.attempt.notFoundBody} action={<Button href="/quizzes" size="sm" variant="secondary">{t.quiz.attempt.backToQuizzes}</Button>} />;
  }

  if (error || !attempt) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="error">{error ?? t.common.error}</Alert>
        <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
      </div>
    );
  }

  const minutes = remaining !== null ? Math.floor(remaining / 60) : 0;
  const seconds = remaining !== null ? remaining % 60 : 0;
  const submitted = attempt.status === "submitted";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{submitted ? t.quiz.attempt.resultTitle : t.quiz.attempt.title}</p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{attempt.quiz.title}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {!submitted && remaining !== null && (
            <Badge tone={remaining < 60 ? "dark" : "outline"} className="ltr-numeric">
              {t.quiz.attempt.timeLeft}: {minutes}:{String(seconds).padStart(2, "0")}
            </Badge>
          )}
          <Button href="/quizzes" variant="secondary" size="sm">{t.quiz.attempt.backToQuizzes}</Button>
        </div>
      </div>

      {submitError && <Alert tone="error">{submitError}</Alert>}
      {submitted && attempt.timedOut && <Alert tone="neutral">{t.quiz.attempt.timeoutNote}</Alert>}

      {submitted && (
        <Card>
          <p className="eyebrow">{t.quiz.attempt.resultTitle}</p>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-hairline bg-soft/50 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.quiz.attempt.score}</p>
              <p className="mt-1.5 text-2xl font-medium text-ink ltr-numeric">{attempt.score} / {attempt.maxScore}</p>
            </div>
            <div className="rounded-xl border border-hairline bg-soft/50 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.quiz.attempt.percentage}</p>
              <p className="mt-1.5 text-2xl font-medium text-ink ltr-numeric">{attempt.percentage}%</p>
            </div>
            <div className="rounded-xl border border-hairline bg-soft/50 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.quiz.attempt.resultTitle}</p>
              <p className="mt-1.5">
                <Badge tone={attempt.passed ? "dark" : "outline"}>{attempt.passed ? t.quiz.attempt.passed : t.quiz.attempt.failed}</Badge>
              </p>
            </div>
            <div className="rounded-xl border border-hairline bg-soft/50 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.quiz.history.date}</p>
              <p className="mt-1.5 text-[13px] font-medium text-charcoal">{formatDateTime(attempt.submittedAt, locale)}</p>
            </div>
          </div>
          <p className="mt-3 text-[12px] text-muted ltr-numeric">{t.quiz.catalog.passScore}: {attempt.quiz.passScore}%</p>
        </Card>
      )}

      <div className="flex flex-col gap-4">
        {attempt.questions.map((question, index) => {
          const selected = answers[question.id] ?? [];
          return (
            <Card key={question.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11.5px] font-medium uppercase tracking-[0.12em] text-muted ltr-numeric">
                    {t.quiz.attempt.question} {index + 1} {t.quiz.attempt.of} {attempt.questions.length}
                  </p>
                  <p className="mt-2 text-[15px] font-medium leading-7 text-ink">{question.question}</p>
                  <p className="mt-1 text-[12px] text-muted">{question.type === "single" ? t.quiz.attempt.singleHint : t.quiz.attempt.multipleHint}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Badge tone="outline" className="ltr-numeric">{question.points} {t.common.points}</Badge>
                  {submitted && (
                    <Badge tone={question.isCorrect ? "dark" : "neutral"}>
                      {question.isCorrect ? t.quiz.attempt.correct : t.quiz.attempt.incorrect}
                    </Badge>
                  )}
                </div>
              </div>

              <ul className="mt-4 flex flex-col gap-2">
                {question.options.map((option) => {
                  const isSelected = selected.includes(option.id);
                  const isCorrect = submitted && option.isCorrect;
                  return (
                    <li key={option.id}>
                      <button
                        type="button"
                        disabled={submitted}
                        onClick={() => toggleOption(question.id, option.id, question.type)}
                        aria-pressed={isSelected}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-start text-[13.5px] transition-colors",
                          isCorrect ? "border-ink bg-soft text-ink" : isSelected ? "border-charcoal/60 bg-paper text-ink" : "border-hairline bg-paper text-charcoal hover:border-charcoal/30",
                          submitted && "cursor-default",
                        )}
                      >
                        <span className="flex items-center gap-3">
                          <span className={cn(
                            "flex h-5 w-5 shrink-0 items-center justify-center border text-[11px]",
                            question.type === "single" ? "rounded-full" : "rounded",
                            isSelected || isCorrect ? "border-ink bg-ink text-paper" : "border-hairline",
                          )}>
                            {isSelected || isCorrect ? <CheckIcon className="h-3 w-3" /> : null}
                          </span>
                          {option.optionText}
                        </span>
                        {submitted && isCorrect && <Badge tone="dark">{t.quiz.attempt.correct}</Badge>}
                        {submitted && isSelected && !isCorrect && <Badge>{t.quiz.attempt.yourAnswer}</Badge>}
                      </button>
                    </li>
                  );
                })}
              </ul>

              {submitted && (
                <div className="mt-3 rounded-xl bg-soft px-4 py-3 text-[12.5px] leading-6 text-charcoal/75">
                  <p>
                    <span className="font-medium text-charcoal">{t.quiz.attempt.yourAnswer}: </span>
                    {selected.length === 0
                      ? t.quiz.attempt.noAnswer
                      : question.options.filter((option) => selected.includes(option.id)).map((option) => option.optionText).join(", ")}
                  </p>
                  <p className="mt-1 ltr-numeric">{t.quiz.attempt.score}: {question.pointsAwarded} / {question.points}</p>
                  {question.explanation && (
                    <p className="mt-2 whitespace-pre-wrap"><span className="font-medium text-charcoal">{t.quiz.attempt.explanation}: </span>{question.explanation}</p>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {!submitted && (
        <div className="flex flex-col items-end gap-3">
          <Button type="button" onClick={() => setConfirmOpen(true)} disabled={submitting}>
            {submitting ? <Spinner /> : null}
            {submitting ? t.quiz.attempt.submitting : t.quiz.attempt.submit}
          </Button>
        </div>
      )}

      {submitted && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button href="/quizzes/history" variant="secondary" size="sm">{t.quiz.attempt.viewHistory}</Button>
          <Button href="/quizzes" size="sm">{t.quiz.attempt.backToQuizzes}</Button>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={t.quiz.attempt.submit}
        body={t.quiz.attempt.submitConfirm}
        confirmLabel={t.quiz.attempt.submit}
        cancelLabel={t.common.cancel}
        busy={submitting}
        onConfirm={() => void submit()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
