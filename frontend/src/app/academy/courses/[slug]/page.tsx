"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { academyApi, ApiError } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import type { CourseDetail } from "@/lib/types";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { LockIcon, CheckIcon, ClockIcon, BookIcon } from "@/components/dashboard/icons";

export default function AcademyCourseDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      setCourse(await academyApi.course(slug));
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

  async function enroll() {
    setEnrolling(true);
    setEnrollError(null);
    try {
      const updated = await academyApi.enroll(slug);
      setCourse(updated);
      setMessage(t.academy.detail.enrolled);
    } catch (err) {
      setEnrollError(describeApiError(err, t));
    } finally {
      setEnrolling(false);
    }
  }

  return (
    <div className="min-h-dvh bg-paper">
      <PublicHeader />
      <main id="main-content" className="mx-auto w-full max-w-[70rem] px-4 py-8 sm:px-6 lg:px-10">
        {loading ? (
          <div className="flex justify-center py-20 text-charcoal" role="status"><Spinner /></div>
        ) : notFound ? (
          <EmptyState title={t.academy.detail.notFound} body={t.academy.detail.notFoundBody} action={<Button href="/academy/courses" variant="secondary" size="sm">{t.academy.browseCatalog}</Button>} />
        ) : error || !course ? (
          <div className="flex flex-col gap-3">
            <Alert tone="error">{error ?? t.common.error}</Alert>
            <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-3">
            <div className="flex flex-col gap-6 lg:col-span-2">
              <div className="overflow-hidden rounded-3xl border border-hairline bg-paper">
                <div className="flex aspect-[16/8] items-center justify-center border-b border-hairline bg-soft">
                  {course.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={course.thumbnailUrl} alt={course.title} className="h-full w-full object-cover" />
                  ) : (
                    <BookIcon className="h-8 w-8 text-charcoal" />
                  )}
                </div>
                <div className="p-5 sm:p-7">
                  <div className="flex flex-wrap items-center gap-2">
                    {course.category && <Badge tone="outline">{course.category.name}</Badge>}
                    <Badge>{t.academy.level[course.level]}</Badge>
                    {course.status !== "published" && <Badge tone="dark">{t.academy.card.draft}</Badge>}
                  </div>
                  <h1 className="mt-3 text-2xl font-medium tracking-tight text-ink sm:text-3xl">{course.title}</h1>
                  {course.summary && <p className="mt-3 text-[14px] leading-7 text-charcoal/70">{course.summary}</p>}
                  {course.description && <p className="mt-3 whitespace-pre-wrap text-[13.5px] leading-7 text-charcoal/75">{course.description}</p>}
                </div>
              </div>

              <section className="rounded-2xl border border-hairline bg-paper p-5 sm:p-6">
                <h2 className="text-[16px] font-medium text-ink">{t.academy.detail.curriculum}</h2>
                {course.sections.length === 0 ? (
                  <p className="mt-3 text-[13px] text-muted">{t.academy.detail.emptyCurriculum}</p>
                ) : (
                  <div className="mt-4 flex flex-col gap-4">
                    {course.sections.map((section) => (
                      <div key={section.id} className="rounded-xl border border-hairline">
                        <div className="border-b border-hairline bg-soft/60 px-4 py-3">
                          <p className="text-[13.5px] font-medium text-ink">{section.title}</p>
                          {section.description && <p className="mt-1 text-[12px] text-charcoal/60">{section.description}</p>}
                        </div>
                        <ul className="divide-y divide-hairline">
                          {section.lessons.map((lesson) => (
                            <li key={lesson.id} className="flex items-center justify-between gap-3 px-4 py-3">
                              <div className="flex min-w-0 items-center gap-2.5">
                                {lesson.locked ? <LockIcon className="h-4 w-4 shrink-0 text-muted" /> : lesson.completed ? <CheckIcon className="h-4 w-4 shrink-0 text-ink" /> : <BookIcon className="h-4 w-4 shrink-0 text-charcoal" />}
                                <span className={`truncate text-[13px] ${lesson.locked ? "text-muted" : "text-charcoal"}`}>{lesson.title}</span>
                              </div>
                              <div className="flex shrink-0 items-center gap-2 text-[11.5px] text-muted">
                                {lesson.durationMinutes ? (
                                  <span className="inline-flex items-center gap-1 ltr-numeric"><ClockIcon className="h-3.5 w-3.5" />{lesson.durationMinutes} {t.academy.detail.duration}</span>
                                ) : null}
                                {lesson.locked && <span className="hidden sm:inline">{t.academy.detail.lockedLesson}</span>}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
                <p className="mt-4 text-[12px] text-muted">{t.academy.detail.previewNote}</p>
              </section>

              {course.announcements.length > 0 && (
                <section className="rounded-2xl border border-hairline bg-paper p-5 sm:p-6">
                  <h2 className="text-[16px] font-medium text-ink">{t.academy.detail.announcements}</h2>
                  <div className="mt-3 flex flex-col gap-3">
                    {course.announcements.map((item) => (
                      <article key={item.id} className="rounded-xl border border-hairline bg-soft/50 p-4">
                        <p className="text-[13.5px] font-medium text-ink">{item.title}</p>
                        <p className="mt-1 whitespace-pre-wrap text-[13px] leading-6 text-charcoal/70">{item.body}</p>
                        <p className="mt-2 text-[11.5px] text-muted">{formatDateTime(item.createdAt, locale)}</p>
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </div>

            <aside className="flex flex-col gap-5">
              <section className="rounded-2xl border border-hairline bg-paper p-5 sm:p-6">
                {message && <Alert tone="success" className="mb-4">{message}</Alert>}
                {enrollError && <Alert tone="error" className="mb-4">{enrollError}</Alert>}
                {course.isEnrolled ? (
                  <>
                    <p className="eyebrow">{t.academy.detail.progress}</p>
                    <p className="mt-2 text-3xl font-medium tracking-tight text-ink ltr-numeric">{course.progress.percent}%</p>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-mist" role="progressbar" aria-valuenow={course.progress.percent} aria-valuemin={0} aria-valuemax={100} aria-label={t.academy.detail.progress}>
                      <div className="h-full rounded-full bg-ink" style={{ width: `${course.progress.percent}%` }} />
                    </div>
                    <p className="mt-2 text-[12px] text-muted ltr-numeric">{course.progress.completedLessons} / {course.progress.totalLessons} {t.academy.detail.lessons}</p>
                    <Button href={`/academy/learn/${course.slug}`} className="mt-4 w-full">{t.academy.detail.continueLearning}</Button>
                  </>
                ) : course.canManage ? (
                  <Button href={`/academy/manage/${course.id}`} className="w-full">{t.academy.manage.editCourse}</Button>
                ) : user ? (
                  <Button type="button" onClick={() => void enroll()} disabled={enrolling} className="w-full">
                    {enrolling ? <Spinner /> : null}
                    {enrolling ? t.academy.detail.enrolling : t.academy.detail.enroll}
                  </Button>
                ) : (
                  <Button href="/sign-in" className="w-full">{t.academy.detail.signInToEnroll}</Button>
                )}
                <dl className="mt-5 flex flex-col gap-2 border-t border-hairline pt-4 text-[12.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted">{t.academy.card.lessons}</dt>
                    <dd className="font-medium text-charcoal ltr-numeric">{course.progress.totalLessons}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted">{t.academy.detail.instructor}</dt>
                    <dd className="font-medium text-charcoal">{course.instructor?.name ?? "—"}</dd>
                  </div>
                </dl>
              </section>

              {course.instructor && (
                <section className="rounded-2xl border border-hairline bg-soft p-5 sm:p-6">
                  <p className="eyebrow">{t.academy.detail.instructor}</p>
                  <div className="mt-3 flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-hairline bg-paper text-[13px] font-medium text-charcoal">
                      {course.instructor.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={course.instructor.avatarUrl} alt={course.instructor.name} className="h-full w-full object-cover" />
                      ) : course.instructor.name.slice(0, 1)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-medium text-ink">{course.instructor.name}</p>
                      {course.instructor.professionalTitle && <p className="truncate text-[12px] text-charcoal/60">{course.instructor.professionalTitle}</p>}
                    </div>
                  </div>
                  {course.instructor.specialisation && <p className="mt-3 text-[12.5px] text-charcoal/70">{course.instructor.specialisation}</p>}
                  {course.instructor.verified && <Badge tone="dark" className="mt-3">{t.publicProfile.verified}</Badge>}
                </section>
              )}
              <Link href="/academy/courses" className="text-[13px] font-medium text-charcoal underline-offset-4 hover:underline">{t.common.back}</Link>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
