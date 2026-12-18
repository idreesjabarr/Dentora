"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { quizApi, quizManageApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import type { Category, PaginationMeta, QuizSummary } from "@/lib/types";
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
import { Textarea } from "@/components/ui/Textarea";

export default function QuizManagePage() {
  const { t } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | "create" | "delete" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<QuizSummary | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [passScore, setPassScore] = useState("60");
  const [timeLimit, setTimeLimit] = useState("");
  const [maxAttempts, setMaxAttempts] = useState("");
  const [availableFrom, setAvailableFrom] = useState("");
  const [availableUntil, setAvailableUntil] = useState("");
  const [shuffle, setShuffle] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const canManage = Boolean(user?.permissions.includes("quizzes.manage") || user?.permissions.includes("quizzes.manage_all"));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await quizManageApi.list({ status: statusFilter || undefined, page, per_page: 12 });
      setQuizzes(result.quizzes);
      setMeta(result.meta);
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
    quizApi.categories().then(setCategories).catch(() => undefined);
  }, []);

  async function createQuiz(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if (!title.trim()) {
      setFormError(t.auth.signUp.validationRequired);
      return;
    }
    setBusy("create");
    try {
      const created = await quizManageApi.create({
        title: title.trim(),
        description: description.trim() || null,
        category_id: categoryId ? Number(categoryId) : null,
        pass_score: Number(passScore) || 60,
        time_limit_minutes: timeLimit ? Number(timeLimit) : null,
        max_attempts: maxAttempts ? Number(maxAttempts) : null,
        shuffle_questions: shuffle,
        available_from: availableFrom || null,
        available_until: availableUntil || null,
      });
      router.push(`/quizzes/manage/${created.id}`);
    } catch (err) {
      setFormError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function togglePublish(quiz: QuizSummary) {
    setBusy(quiz.id);
    setMessage(null);
    setError(null);
    try {
      if (quiz.status === "published") {
        await quizManageApi.unpublish(quiz.id);
        setMessage(t.quiz.manage.unpublishedMsg);
      } else {
        await quizManageApi.publish(quiz.id);
        setMessage(t.quiz.manage.publishedMsg);
      }
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function removeQuiz() {
    if (!deleteTarget) return;
    setBusy("delete");
    try {
      await quizManageApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      setMessage(t.quiz.manage.deleted);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  if (!canManage) {
    return <EmptyState title={t.auth.errors.forbidden} body={t.admin.forbiddenBody} action={<Button href="/dashboard" size="sm">{t.common.backToDashboard}</Button>} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">{t.quiz.manage.subtitle}</p>
        <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{t.quiz.manage.title}</h2>
      </div>

      <Card>
        <p className="eyebrow">{t.quiz.manage.newQuiz}</p>
        {formError && <Alert tone="error" className="mt-3">{formError}</Alert>}
        <form onSubmit={(event) => void createQuiz(event)} className="mt-4 flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t.common.title} htmlFor="quiz-title" required>
              <Input id="quiz-title" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </Field>
            <Field label={t.common.category} htmlFor="quiz-category" optionalLabel={t.common.optional}>
              <Select id="quiz-category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                <option value="">{t.community.feed.noCategory}</option>
                {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </Select>
            </Field>
            <Field label={t.quiz.manage.passScore} htmlFor="quiz-pass">
              <Input id="quiz-pass" type="number" min={0} max={100} value={passScore} onChange={(event) => setPassScore(event.target.value)} />
            </Field>
            <Field label={t.quiz.manage.timeLimitMinutes} htmlFor="quiz-time" hint={t.quiz.manage.noTimeLimit}>
              <Input id="quiz-time" type="number" min={1} max={180} value={timeLimit} onChange={(event) => setTimeLimit(event.target.value)} />
            </Field>
            <Field label={t.quiz.manage.maxAttempts} htmlFor="quiz-max" hint={t.quiz.manage.noMaxAttempts}>
              <Input id="quiz-max" type="number" min={1} max={20} value={maxAttempts} onChange={(event) => setMaxAttempts(event.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t.quiz.manage.availabilityFrom} htmlFor="quiz-from">
                <Input id="quiz-from" type="datetime-local" value={availableFrom} onChange={(event) => setAvailableFrom(event.target.value)} />
              </Field>
              <Field label={t.quiz.manage.availabilityUntil} htmlFor="quiz-until">
                <Input id="quiz-until" type="datetime-local" value={availableUntil} onChange={(event) => setAvailableUntil(event.target.value)} />
              </Field>
            </div>
          </div>
          <Field label={t.quiz.manage.explanation} htmlFor="quiz-description" optionalLabel={t.common.optional}>
            <Textarea id="quiz-description" value={description} onChange={(event) => setDescription(event.target.value)} />
          </Field>
          <label className="flex items-center gap-2 text-[13px] text-charcoal">
            <input type="checkbox" checked={shuffle} onChange={(event) => setShuffle(event.target.checked)} className="h-4 w-4 rounded border-hairline" />
            {t.quiz.manage.shuffle}
          </label>
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={busy === "create"}>
              {busy === "create" ? <Spinner /> : null}
              {busy === "create" ? t.common.processing : t.quiz.manage.createQuiz}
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
        <p className="eyebrow">{t.quiz.title}</p>
        <Select aria-label={t.common.status} value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} className="h-9 w-44 text-[12.5px]">
          <option value="">{t.common.allStatuses}</option>
          <option value="published">{t.academy.card.published}</option>
          <option value="draft">{t.academy.card.draft}</option>
        </Select>
      </div>

      {loading ? (
        <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
      ) : quizzes.length === 0 && !error ? (
        <EmptyState title={t.quiz.manage.empty} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {quizzes.map((quiz) => (
              <article key={quiz.id} className="flex flex-col rounded-2xl border border-hairline bg-paper p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-[15px] font-medium text-ink">{quiz.title}</h3>
                    <p className="mt-1 text-[12px] text-muted ltr-numeric">{quiz.questionsCount ?? 0} {t.quiz.detail.questionCount.toLowerCase()} · {quiz.passScore}%</p>
                  </div>
                  <Badge tone={quiz.status === "published" ? "dark" : "outline"}>
                    {quiz.status === "published" ? t.academy.card.published : t.academy.card.draft}
                  </Badge>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Button href={`/quizzes/manage/${quiz.id}`} size="sm" variant="secondary">{t.quiz.manage.editQuiz}</Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => void togglePublish(quiz)} disabled={busy === quiz.id}>
                    {busy === quiz.id ? <Spinner /> : null}
                    {quiz.status === "published" ? t.quiz.manage.unpublish : t.quiz.manage.publish}
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setDeleteTarget(quiz)} className="ms-auto text-charcoal/70">{t.common.delete}</Button>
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
        <Link href="/dashboard" className="underline-offset-4 hover:text-ink hover:underline">{t.common.backToDashboard}</Link>
      </p>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t.common.deleteConfirmTitle}
        body={t.quiz.manage.deleteConfirmBody}
        confirmLabel={t.common.confirmAction}
        cancelLabel={t.common.cancel}
        busy={busy === "delete"}
        onConfirm={() => void removeQuiz()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
