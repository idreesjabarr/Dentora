"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { academyApi, academyManageApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import type { Category, Course, InstructorStats, PaginationMeta } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { StatTile } from "@/components/ui/StatTile";
import { Textarea } from "@/components/ui/Textarea";

export default function AcademyManagePage() {
  const { t } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [stats, setStats] = useState<InstructorStats | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | "create" | "delete" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Course | null>(null);

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [level, setLevel] = useState("beginner");
  const [formError, setFormError] = useState<string | null>(null);

  const canManage = Boolean(user?.permissions.includes("academy.courses.manage") || user?.permissions.includes("academy.courses.manage_all"));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, statResult] = await Promise.all([
        academyManageApi.list({ status: statusFilter || undefined, page, per_page: 12 }),
        academyManageApi.stats(),
      ]);
      setCourses(list.courses);
      setMeta(list.meta);
      setStats(statResult);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    academyApi.categories().then(setCategories).catch(() => undefined);
  }, []);

  async function createCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setMessage(null);
    if (!title.trim()) {
      setFormError(t.auth.signUp.validationRequired);
      return;
    }
    setBusy("create");
    try {
      const created = await academyManageApi.create({
        title: title.trim(),
        summary: summary.trim() || null,
        description: description.trim() || null,
        category_id: categoryId ? Number(categoryId) : null,
        level,
      });
      router.push(`/academy/manage/${created.id}`);
    } catch (err) {
      setFormError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function togglePublish(course: Course) {
    setBusy(course.id);
    setMessage(null);
    setError(null);
    try {
      if (course.status === "published") await academyManageApi.unpublish(course.id);
      else await academyManageApi.publish(course.id);
      setMessage(course.status === "published" ? t.academy.manage.unpublished : t.academy.manage.published);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function removeCourse() {
    if (!deleteTarget) return;
    setBusy("delete");
    try {
      await academyManageApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      setMessage(t.academy.manage.deleted);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  if (!canManage) {
    return (
      <EmptyState
        title={t.auth.errors.forbidden}
        body={t.admin.forbiddenBody}
        action={<Button href="/dashboard" size="sm">{t.common.backToDashboard}</Button>}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">{t.academy.manage.subtitle}</p>
        <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{t.academy.manage.title}</h2>
      </div>

      {stats && (
        <Card>
          <p className="eyebrow">{t.academy.manage.statsTitle}</p>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <StatTile label={t.dashboard.statCourses} value={stats.courses} />
            <StatTile label={t.dashboard.statPublished} value={stats.publishedCourses} />
            <StatTile label={t.dashboard.statStudents} value={stats.students} />
            <StatTile label={t.academy.manage.enrollments} value={stats.enrollments} />
            <StatTile label={t.dashboard.statLessons} value={stats.lessons} />
            <StatTile label={t.dashboard.statQuizzes} value={stats.quizzes} />
            <StatTile label={t.dashboard.complete} value={stats.completedEnrollments} />
            <StatTile label={t.academy.card.draft} value={stats.draftCourses} />
          </div>
        </Card>
      )}

      <Card>
        <p className="eyebrow">{t.academy.manage.newCourse}</p>
        {formError && <Alert tone="error" className="mt-3">{formError}</Alert>}
        <form onSubmit={(event) => void createCourse(event)} className="mt-4 flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t.common.title} htmlFor="course-title" required>
              <Input id="course-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t.academy.catalog.title} required />
            </Field>
            <Field label={t.common.category} htmlFor="course-category" optionalLabel={t.common.optional}>
              <Select id="course-category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                <option value="">{t.community.feed.noCategory}</option>
                {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </Select>
            </Field>
            <Field label={t.common.level} htmlFor="course-level">
              <Select id="course-level" value={level} onChange={(event) => setLevel(event.target.value)}>
                <option value="beginner">{t.academy.level.beginner}</option>
                <option value="intermediate">{t.academy.level.intermediate}</option>
                <option value="advanced">{t.academy.level.advanced}</option>
              </Select>
            </Field>
            <Field label={t.academy.detail.overview} htmlFor="course-summary" optionalLabel={t.common.optional}>
              <Input id="course-summary" value={summary} onChange={(event) => setSummary(event.target.value)} maxLength={300} />
            </Field>
          </div>
          <Field label={t.academy.manage.body} htmlFor="course-description" optionalLabel={t.common.optional}>
            <Textarea id="course-description" value={description} onChange={(event) => setDescription(event.target.value)} />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={busy === "create"}>
              {busy === "create" ? <Spinner /> : null}
              {busy === "create" ? t.academy.manage.creating : t.academy.manage.createCourse}
            </Button>
          </div>
        </form>
      </Card>

      {message && <Alert tone="success">{message}</Alert>}
      {error && (
        <div className="flex flex-col gap-3">
          <Alert tone="error">{error}</Alert>
          <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="eyebrow">{t.academy.manage.myCourses}</p>
        <Select aria-label={t.common.status} value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} className="h-9 w-44 text-[12.5px]">
          <option value="">{t.common.allStatuses}</option>
          <option value="published">{t.academy.card.published}</option>
          <option value="draft">{t.academy.card.draft}</option>
        </Select>
      </div>

      {loading ? (
        <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
      ) : courses.length === 0 && !error ? (
        <EmptyState title={t.academy.manage.empty} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {courses.map((course) => (
              <article key={course.id} className="flex flex-col rounded-2xl border border-hairline bg-paper p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-[15px] font-medium text-ink">{course.title}</h3>
                    <p className="mt-1 text-[12px] text-muted ltr-numeric">
                      {course.lessonsCount ?? 0} {t.academy.card.lessons} · {course.enrollmentsCount ?? 0} {t.academy.card.students}
                    </p>
                  </div>
                  <Badge tone={course.status === "published" ? "dark" : "outline"}>
                    {course.status === "published" ? t.academy.card.published : t.academy.card.draft}
                  </Badge>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Button href={`/academy/manage/${course.id}`} size="sm" variant="secondary">{t.academy.manage.editCourse}</Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => void togglePublish(course)} disabled={busy === course.id}>
                    {busy === course.id ? <Spinner /> : null}
                    {course.status === "published" ? t.academy.manage.unpublish : t.academy.manage.publish}
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setDeleteTarget(course)} className="ms-auto text-charcoal/70">
                    {t.common.delete}
                  </Button>
                </div>
              </article>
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

      <p className="text-[12px] text-muted">
        <Link href="/dashboard" className="underline-offset-4 hover:underline">{t.common.backToDashboard}</Link>
      </p>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t.common.deleteConfirmTitle}
        body={t.common.deleteConfirmBody}
        confirmLabel={t.common.confirmAction}
        cancelLabel={t.common.cancel}
        busy={busy === "delete"}
        onConfirm={() => void removeCourse()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
