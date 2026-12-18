"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { academyApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import type { Category, Course } from "@/lib/types";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { CourseCard } from "@/components/academy/CourseCard";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";

export default function AcademyLandingPage() {
  const { t } = useI18n();
  const [categories, setCategories] = useState<Category[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cats, list] = await Promise.all([academyApi.categories(), academyApi.courses({ per_page: 6 })]);
      setCategories(cats);
      setCourses(list.courses);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <div className="min-h-dvh bg-paper">
      <PublicHeader />
      <main id="main-content" className="mx-auto w-full max-w-[70rem] px-4 py-10 sm:px-6 lg:px-10">
        <section className="rounded-3xl border border-hairline bg-soft p-6 sm:p-10">
          <p className="eyebrow">{t.academy.title}</p>
          <h1 className="mt-3 max-w-2xl text-3xl font-medium tracking-tight text-ink sm:text-[2.5rem] sm:leading-tight">{t.academy.landingTitle}</h1>
          <p className="mt-4 max-w-2xl text-[14px] leading-7 text-charcoal/70">{t.academy.landingBody}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button href="/academy/courses">{t.academy.browseCatalog}</Button>
            {categories.length > 0 && (
              <Button href="/quizzes" variant="secondary">{t.quiz.title}</Button>
            )}
          </div>
          <dl className="mt-8 grid gap-4 border-t border-hairline pt-6 sm:grid-cols-3">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{t.academy.statsCourses}</dt>
              <dd className="mt-1 text-2xl font-medium text-ink ltr-numeric">{courses.length > 0 ? (courses.length > 5 ? "6+" : courses.length) : 0}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{t.academy.statsCategories}</dt>
              <dd className="mt-1 text-2xl font-medium text-ink ltr-numeric">{categories.length}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{t.academy.statsFree}</dt>
              <dd className="mt-1 text-[13px] font-medium text-charcoal">{t.academy.statsFreeValue}</dd>
            </div>
          </dl>
        </section>

        {error && (
          <div className="mt-6 flex flex-col gap-3">
            <Alert tone="error">{error}</Alert>
            <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
        ) : (
          <>
            <section className="mt-10">
              <p className="eyebrow">{t.academy.categoriesTitle}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {categories.map((category) => (
                  <Link
                    key={category.id}
                    href={`/academy/courses?category=${category.slug}`}
                    className="rounded-full border border-hairline bg-paper px-4 py-2 text-[13px] text-charcoal transition-colors hover:border-charcoal/40 hover:text-ink"
                  >
                    {category.name}
                  </Link>
                ))}
              </div>
            </section>

            <section className="mt-10">
              <div className="flex items-end justify-between gap-4">
                <p className="eyebrow">{t.academy.featuredTitle}</p>
                <Link href="/academy/courses" className="text-[13px] font-medium text-ink underline-offset-4 hover:underline">{t.academy.browseCatalog}</Link>
              </div>
              {courses.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-dashed border-hairline bg-paper px-6 py-12 text-center text-[13.5px] text-muted">
                  {t.academy.catalog.emptyBody}
                </div>
              ) : (
                <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {courses.map((course) => <CourseCard key={course.id} course={course} />)}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
