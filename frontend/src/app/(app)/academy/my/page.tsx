"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { academyApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import type { Enrollment, PaginationMeta } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Spinner } from "@/components/ui/Spinner";

export default function MyCoursesPage() {
  const { t } = useI18n();
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await academyApi.myCourses({ page, per_page: 12 });
      setEnrollments(result.enrollments);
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

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t.academy.learn.title}</p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{t.sidebar.myCourses}</h2>
        </div>
        <Button href="/academy/courses" variant="secondary" size="sm">{t.academy.browseCatalog}</Button>
      </div>

      {error && (
        <div className="flex flex-col gap-3">
          <Alert tone="error">{error}</Alert>
          <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
      ) : enrollments.length === 0 && !error ? (
        <EmptyState
          title={t.dashboard.noEnrolled}
          body={t.academy.landingBody}
          action={<Button href="/academy/courses" size="sm">{t.dashboard.exploreAcademy}</Button>}
        />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {enrollments.map((enrollment) => (
              <Card key={enrollment.id} className="flex flex-col">
                {enrollment.course && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      {enrollment.course.category ? <Badge tone="outline">{enrollment.course.category.name}</Badge> : <span />}
                      <Badge tone={enrollment.status === "completed" ? "dark" : "neutral"}>
                        {enrollment.status === "completed" ? t.dashboard.complete : t.dashboard.inProgress}
                      </Badge>
                    </div>
                    <h3 className="mt-3 text-[15px] font-medium leading-snug text-ink">{enrollment.course.title}</h3>
                    <p className="mt-2 text-[12px] text-muted ltr-numeric">{enrollment.progress?.completedLessons ?? 0} / {enrollment.progress?.totalLessons ?? 0} {t.academy.card.lessons}</p>
                    <ProgressBar value={enrollment.progress?.percent ?? 0} label={enrollment.course.title} className="mt-2" />
                    <div className="mt-4 flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-ink ltr-numeric">{enrollment.progress?.percent ?? 0}%</span>
                      <Link href={`/academy/learn/${enrollment.course.slug}`} className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">
                        {t.academy.detail.continueLearning}
                      </Link>
                    </div>
                  </>
                )}
              </Card>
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
