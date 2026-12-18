"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { quizApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/components/providers/I18nProvider";
import type { Attempt, PaginationMeta, QuizStudentStats } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { Spinner } from "@/components/ui/Spinner";
import { StatTile } from "@/components/ui/StatTile";

export default function QuizHistoryPage() {
  const { t, locale } = useI18n();
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [stats, setStats] = useState<QuizStudentStats | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await quizApi.myAttempts({ page, per_page: 15 });
      setAttempts(result.attempts);
      setMeta(result.meta);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [page, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    quizApi.myStats().then(setStats).catch(() => undefined);
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t.quiz.history.subtitle}</p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{t.quiz.history.title}</h2>
        </div>
        <Button href="/quizzes" variant="secondary" size="sm">{t.quiz.title}</Button>
      </div>

      {stats && (
        <Card>
          <p className="eyebrow">{t.quiz.history.statsTitle}</p>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-5">
            <StatTile label={t.quiz.history.totalAttempts} value={stats.totalAttempts} />
            <StatTile label={t.quiz.history.average} value={`${stats.averagePercentage}%`} />
            <StatTile label={t.quiz.history.best} value={`${stats.bestPercentage}%`} />
            <StatTile label={t.quiz.history.passRate} value={`${stats.passRate}%`} />
            <StatTile label={t.quiz.title} value={stats.quizzesTaken} />
          </div>
        </Card>
      )}

      {error && (
        <div className="flex flex-col gap-3">
          <Alert tone="error">{error}</Alert>
          <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
      ) : attempts.length === 0 && !error ? (
        <EmptyState title={t.quiz.history.empty} action={<Button href="/quizzes" size="sm">{t.quiz.title}</Button>} />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-hairline bg-paper">
            <table className="w-full min-w-[36rem] border-collapse text-start">
              <thead>
                <tr className="border-b border-hairline bg-soft/60">
                  <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.quiz.history.quiz}</th>
                  <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.quiz.attempt.percentage}</th>
                  <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.quiz.history.result}</th>
                  <th className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.quiz.history.date}</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {attempts.map((attempt) => (
                  <tr key={attempt.id} className="border-b border-hairline last:border-b-0">
                    <td className="px-4 py-3 text-[13px] font-medium text-ink">{attempt.quiz.title}</td>
                    <td className="px-4 py-3 text-[13px] text-charcoal ltr-numeric">{attempt.score} / {attempt.maxScore} ({attempt.percentage}%)</td>
                    <td className="px-4 py-3">
                      <Badge tone={attempt.passed ? "dark" : "outline"}>{attempt.passed ? t.quiz.attempt.passed : t.quiz.attempt.failed}</Badge>
                    </td>
                    <td className="px-4 py-3 text-[12px] text-muted">{formatDateTime(attempt.submittedAt, locale)}</td>
                    <td className="px-4 py-3 text-end">
                      <Link href={`/quizzes/attempts/${attempt.id}`} className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.quiz.history.view}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {meta && (
            <Pagination
              currentPage={meta.current_page}
              lastPage={meta.last_page}
              labels={{ previous: t.common.previous, next: t.common.next, page: t.common.page, of: t.common.of }}
              onPage={setPage}
              disabled={loading}
            />
          )}
        </>
      )}
    </div>
  );
}
