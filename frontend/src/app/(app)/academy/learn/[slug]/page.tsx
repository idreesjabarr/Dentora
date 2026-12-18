"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { academyApi, ApiError } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import type { CourseDetail, LessonDetail } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Spinner } from "@/components/ui/Spinner";
import { CheckIcon, DownloadIcon, LockIcon, PlayIcon, ClockIcon } from "@/components/dashboard/icons";
import { cn } from "@/lib/cn";

export default function LearnCoursePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { t } = useI18n();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notEnrolled, setNotEnrolled] = useState(false);
  const [lesson, setLesson] = useState<LessonDetail | null>(null);
  const [lessonLoading, setLessonLoading] = useState(false);
  const [lessonError, setLessonError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadCourse = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotEnrolled(false);
    try {
      const detail = await academyApi.course(slug);
      setCourse(detail);
      if (!detail.isEnrolled && !detail.canManage) {
        setNotEnrolled(true);
        return;
      }
      const first = detail.sections.flatMap((section) => section.lessons).find((item) => !item.locked);
      if (first) {
        setLessonLoading(true);
        try {
          setLesson(await academyApi.lesson(first.id));
        } catch (err) {
          setLessonError(describeApiError(err, t));
        } finally {
          setLessonLoading(false);
        }
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setError(t.academy.detail.notFoundBody);
      else setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [slug, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadCourse();
  }, [loadCourse]);

  async function openLesson(id: number) {
    setLessonError(null);
    setMessage(null);
    setLessonLoading(true);
    try {
      setLesson(await academyApi.lesson(id));
    } catch (err) {
      setLessonError(describeApiError(err, t));
    } finally {
      setLessonLoading(false);
    }
  }

  async function toggleComplete() {
    if (!lesson) return;
    setBusy(true);
    setMessage(null);
    setLessonError(null);
    try {
      const result = lesson.completed ? await academyApi.uncompleteLesson(lesson.id) : await academyApi.completeLesson(lesson.id);
      setLesson({ ...lesson, completed: result.completed, progress: result.progress });
      const detail = await academyApi.course(slug);
      setCourse(detail);
      setMessage(result.completed ? t.academy.learn.lessonCompleted : t.academy.learn.lessonIncomplete);
    } catch (err) {
      setLessonError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <div className="flex justify-center py-20 text-charcoal" role="status"><Spinner /></div>;
  }

  if (notEnrolled) {
    return (
      <EmptyState
        title={t.academy.learn.notEnrolled}
        body={t.academy.detail.previewNote}
        action={<Button href={`/academy/courses/${slug}`} size="sm">{t.academy.detail.enroll}</Button>}
      />
    );
  }

  if (error || !course) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="error">{error ?? t.common.error}</Alert>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => void loadCourse()}>{t.common.retry}</Button>
          <Button href="/academy/courses" size="sm" variant="secondary">{t.academy.browseCatalog}</Button>
        </div>
      </div>
    );
  }

  const flatLessons = course.sections.flatMap((section) => section.lessons);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t.academy.learn.title}</p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{course.title}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button href={`/academy/courses/${course.slug}`} variant="secondary" size="sm">{t.academy.learn.backToCourse}</Button>
          {course.isEnrolled && (
            <Button href={`/community`} variant="ghost" size="sm">{t.sidebar.community}</Button>
          )}
        </div>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="eyebrow">{t.academy.learn.progressLabel}</p>
          <span className="text-[13px] font-medium text-ink ltr-numeric">{course.progress.percent}% · {course.progress.completedLessons}/{course.progress.totalLessons}</span>
        </div>
        <ProgressBar value={course.progress.percent} label={t.academy.learn.progressLabel} className="mt-3" />
        {course.progress.totalLessons > 0 && course.progress.completedLessons >= course.progress.totalLessons && (
          <p className="mt-2 text-[12.5px] font-medium text-ink">{t.academy.learn.allComplete}</p>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <aside className="flex flex-col gap-4 lg:col-span-1">
          {course.sections.map((section) => (
            <div key={section.id} className="overflow-hidden rounded-2xl border border-hairline bg-paper">
              <div className="border-b border-hairline bg-soft/60 px-4 py-3">
                <p className="text-[13px] font-medium text-ink">{section.title}</p>
              </div>
              <ul className="divide-y divide-hairline">
                {section.lessons.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => !item.locked && void openLesson(item.id)}
                      disabled={item.locked}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 px-4 py-3 text-start transition-colors",
                        lesson?.id === item.id ? "bg-soft" : "hover:bg-soft/60",
                        item.locked && "cursor-not-allowed opacity-60",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {lesson?.id === item.id ? <PlayIcon className="h-4 w-4 shrink-0 text-ink" /> : item.locked ? <LockIcon className="h-4 w-4 shrink-0 text-muted" /> : item.completed ? <CheckIcon className="h-4 w-4 shrink-0 text-ink" /> : <PlayIcon className="h-4 w-4 shrink-0 text-muted" />}
                        <span className="truncate text-[13px] text-charcoal">{item.title}</span>
                      </span>
                      {item.durationMinutes ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted ltr-numeric"><ClockIcon className="h-3 w-3" />{item.durationMinutes}</span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {flatLessons.length === 0 && <p className="text-[13px] text-muted">{t.academy.detail.emptyCurriculum}</p>}
        </aside>

        <section className="lg:col-span-2">
          <Card>
            {message && <Alert tone="success" className="mb-4">{message}</Alert>}
            {lessonError && <Alert tone="error" className="mb-4">{lessonError}</Alert>}
            {lessonLoading ? (
              <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
            ) : !lesson ? (
              <p className="text-[13px] text-charcoal/65">{t.academy.learn.selectLesson}</p>
            ) : (
              <article>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="outline">{lesson.contentType}</Badge>
                  {lesson.completed && <Badge tone="dark">{t.academy.learn.completed}</Badge>}
                  {lesson.durationMinutes ? <span className="text-[11.5px] text-muted ltr-numeric">{lesson.durationMinutes} {t.common.minutes}</span> : null}
                </div>
                <h3 className="mt-3 text-xl font-medium tracking-tight text-ink">{lesson.title}</h3>

                {lesson.body && <p className="mt-4 whitespace-pre-wrap text-[13.5px] leading-7 text-charcoal/80">{lesson.body}</p>}

                {lesson.imageUrl && (
                  <div className="mt-4 overflow-hidden rounded-xl border border-hairline bg-soft">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={lesson.imageUrl} alt={lesson.title} className="h-auto w-full object-contain" />
                  </div>
                )}

                {lesson.videoUrl && (
                  <div className="mt-4 rounded-xl border border-hairline bg-soft/60 p-4">
                    <a href={lesson.videoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-[13.5px] font-medium text-ink underline-offset-4 hover:underline">
                      <PlayIcon className="h-4 w-4" />
                      {t.academy.learn.openVideo}
                    </a>
                    <p className="mt-2 break-all text-[12px] text-muted ltr-numeric">{lesson.videoUrl}</p>
                  </div>
                )}

                {lesson.hasResource && lesson.resourceDownloadUrl && (
                  <div className="mt-4 rounded-xl border border-hairline bg-soft/60 p-4">
                    <p className="text-[12.5px] text-charcoal/70">{lesson.resourceName ?? "resource"}</p>
                    <a
                      href={lesson.resourceDownloadUrl}
                      className="mt-2 inline-flex items-center gap-2 rounded-full border border-hairline bg-paper px-4 py-2 text-[13px] font-medium text-ink hover:border-charcoal/40"
                    >
                      <DownloadIcon className="h-4 w-4" />
                      {t.academy.learn.downloadResource}
                    </a>
                  </div>
                )}

                {!lesson.body && !lesson.imageUrl && !lesson.videoUrl && !lesson.hasResource && (
                  <p className="mt-4 text-[13px] text-muted">{t.academy.learn.noContent}</p>
                )}

                <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-hairline pt-5">
                  <Button type="button" onClick={() => void toggleComplete()} disabled={busy} size="sm">
                    {busy ? <Spinner /> : <CheckIcon className="h-4 w-4" />}
                    {lesson.completed ? t.academy.learn.markIncomplete : t.academy.learn.markComplete}
                  </Button>
                </div>
              </article>
            )}
          </Card>
          <p className="mt-3 text-center text-[12px] text-muted">
            <Link href="/academy/my" className="underline-offset-4 hover:underline">{t.sidebar.myCourses}</Link>
          </p>
        </section>
      </div>
    </div>
  );
}
