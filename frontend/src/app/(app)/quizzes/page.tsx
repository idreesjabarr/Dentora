"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { quizApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import type { Category, PaginationMeta, QuizStudentStats, QuizSummary } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { inputClasses } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { StatTile } from "@/components/ui/StatTile";
import { cn } from "@/lib/cn";

export default function QuizzesPage() {
  const { t } = useI18n();
  const [categories, setCategories] = useState<Category[]>([]);
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [stats, setStats] = useState<QuizStudentStats | null>(null);
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await quizApi.list({ q: appliedQ || undefined, category: category || undefined, page, per_page: 9 });
      setQuizzes(result.quizzes);
      setMeta(result.meta);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [appliedQ, category, page, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    quizApi.categories().then(setCategories).catch(() => undefined);
    quizApi.myStats().then(setStats).catch(() => undefined);
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setAppliedQ(q.trim());
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t.quiz.subtitle}</p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{t.quiz.title}</h2>
        </div>
        <Button href="/quizzes/history" variant="secondary" size="sm">{t.quiz.history.title}</Button>
      </div>

      {stats && stats.totalAttempts > 0 && (
        <Card>
          <p className="eyebrow">{t.quiz.history.statsTitle}</p>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <StatTile label={t.quiz.history.totalAttempts} value={stats.totalAttempts} />
            <StatTile label={t.quiz.history.average} value={`${stats.averagePercentage}%`} />
            <StatTile label={t.quiz.history.best} value={`${stats.bestPercentage}%`} />
            <StatTile label={t.quiz.history.passRate} value={`${stats.passRate}%`} />
          </div>
        </Card>
      )}

      <form onSubmit={submit} className="flex flex-col gap-3 rounded-2xl border border-hairline bg-paper p-4 sm:flex-row sm:items-center sm:p-5">
        <input
          type="search"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder={t.quiz.catalog.searchPlaceholder}
          aria-label={t.quiz.catalog.searchPlaceholder}
          className={cn(inputClasses, "sm:flex-1")}
        />
        <Select aria-label={t.common.category} value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} className="sm:w-56">
          <option value="">{t.common.allCategories}</option>
          {categories.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
        </Select>
        <Button type="submit" size="sm">{t.common.search}</Button>
      </form>

      {error && (
        <div className="flex flex-col gap-3">
          <Alert tone="error">{error}</Alert>
          <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
      ) : quizzes.length === 0 && !error ? (
        <EmptyState title={t.quiz.catalog.empty} body={t.quiz.catalog.emptyBody} />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {quizzes.map((quiz) => (
              <Link key={quiz.id} href={`/quizzes/${quiz.slug}`} className="flex flex-col rounded-2xl border border-hairline bg-paper p-5 transition-colors hover:border-charcoal/25">
                <div className="flex flex-wrap items-center gap-2">
                  {quiz.category && <Badge tone="outline">{quiz.category.name}</Badge>}
                </div>
                <h3 className="mt-3 text-[15.5px] font-medium leading-snug text-ink">{quiz.title}</h3>
                {quiz.description && <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-charcoal/65">{quiz.description}</p>}
                <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-hairline pt-3 text-[11.5px] text-muted">
                  <div>
                    <dt>{t.quiz.detail.questionCount}</dt>
                    <dd className="mt-0.5 text-[13px] font-medium text-charcoal ltr-numeric">{quiz.questionsCount ?? 0}</dd>
                  </div>
                  <div>
                    <dt>{t.quiz.catalog.passScore}</dt>
                    <dd className="mt-0.5 text-[13px] font-medium text-charcoal ltr-numeric">{quiz.passScore}%</dd>
                  </div>
                  <div>
                    <dt>{t.quiz.catalog.timeLimit}</dt>
                    <dd className="mt-0.5 text-[13px] font-medium text-charcoal ltr-numeric">{quiz.timeLimitMinutes ? `${quiz.timeLimitMinutes} ${t.common.minutes}` : t.quiz.catalog.noLimit}</dd>
                  </div>
                </dl>
                <span className="mt-4 inline-flex text-[12.5px] font-medium text-ink">{t.quiz.catalog.view} →</span>
              </Link>
            ))}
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
