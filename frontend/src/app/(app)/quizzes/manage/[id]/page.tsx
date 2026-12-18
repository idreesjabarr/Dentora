"use client";

import { use, useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { quizApi, quizManageApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import type { Category, QuizAdminStats, QuizDetail, QuizQuestion } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { StatTile } from "@/components/ui/StatTile";
import { Textarea } from "@/components/ui/Textarea";

interface OptionDraft {
  id?: number;
  text: string;
  correct: boolean;
}

function QuestionForm({ quiz, question, onDone, onCancel }: { quiz: QuizDetail; question?: QuizQuestion; onDone: (updated: QuizDetail) => void; onCancel?: () => void }) {
  const { t } = useI18n();
  const [text, setText] = useState(question?.question ?? "");
  const [type, setType] = useState<"single" | "multiple">(question?.type ?? "single");
  const [points, setPoints] = useState(String(question?.points ?? 1));
  const [explanation, setExplanation] = useState(question?.explanation ?? "");
  const [options, setOptions] = useState<OptionDraft[]>(
    question?.options.map((option) => ({ id: option.id, text: option.optionText, correct: Boolean(option.isCorrect) })) ?? [
      { text: "", correct: true },
      { text: "", correct: false },
    ],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function setCorrect(index: number) {
    setOptions((current) => current.map((option, i) => ({
      ...option,
      correct: type === "single" ? i === index : (i === index ? !option.correct : option.correct),
    })));
  }

  function updateOption(index: number, value: string) {
    setOptions((current) => current.map((option, i) => (i === index ? { ...option, text: value } : option)));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!text.trim()) {
      setError(t.auth.signUp.validationRequired);
      return;
    }
    if (options.some((option) => !option.text.trim())) {
      setError(t.quiz.manage.optionPlaceholder);
      return;
    }
    setBusy(true);
    try {
      const payload = {
        question: text.trim(),
        type,
        explanation: explanation.trim() || null,
        points: Number(points) || 1,
        options: options.map((option, index) => ({
          ...(option.id ? { id: option.id } : {}),
          option_text: option.text.trim(),
          is_correct: option.correct,
          position: index + 1,
        })),
      };
      const updated = question ? await quizManageApi.updateQuestion(question.id, payload) : await quizManageApi.addQuestion(quiz.id, payload);
      onDone(updated);
      if (!question) {
        setText("");
        setExplanation("");
        setOptions([{ text: "", correct: true }, { text: "", correct: false }]);
      }
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4 rounded-xl border border-hairline bg-soft/40 p-4">
      {error && <Alert tone="error">{error}</Alert>}
      <Field label={t.quiz.manage.questionText} htmlFor={`q-text-${question?.id ?? "new"}`} required>
        <Textarea id={`q-text-${question?.id ?? "new"}`} value={text} onChange={(event) => setText(event.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t.quiz.manage.questionType} htmlFor={`q-type-${question?.id ?? "new"}`}>
          <Select id={`q-type-${question?.id ?? "new"}`} value={type} onChange={(event) => setType(event.target.value as "single" | "multiple")}>
            <option value="single">{t.quiz.manage.single}</option>
            <option value="multiple">{t.quiz.manage.multiple}</option>
          </Select>
        </Field>
        <Field label={t.quiz.manage.points} htmlFor={`q-points-${question?.id ?? "new"}`}>
          <Input id={`q-points-${question?.id ?? "new"}`} type="number" min={1} max={100} value={points} onChange={(event) => setPoints(event.target.value)} />
        </Field>
        <Field label={t.quiz.manage.explanation} htmlFor={`q-expl-${question?.id ?? "new"}`} optionalLabel={t.common.optional}>
          <Input id={`q-expl-${question?.id ?? "new"}`} value={explanation} onChange={(event) => setExplanation(event.target.value)} />
        </Field>
      </div>
      <div>
        <p className="text-[13px] font-medium text-charcoal">{t.quiz.manage.options}</p>
        <div className="mt-2 flex flex-col gap-2">
          {options.map((option, index) => (
            <div key={index} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCorrect(index)}
                aria-pressed={option.correct}
                title={t.quiz.manage.correct}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[11px] font-medium ${option.correct ? "border-ink bg-ink text-paper" : "border-hairline bg-paper text-muted"}`}
              >
                {option.correct ? "✓" : index + 1}
              </button>
              <Input value={option.text} onChange={(event) => updateOption(index, event.target.value)} placeholder={t.quiz.manage.optionPlaceholder} aria-label={`${t.quiz.manage.optionPlaceholder} ${index + 1}`} />
              {options.length > 2 && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setOptions((current) => current.filter((_, i) => i !== index))} className="text-charcoal/60">×</Button>
              )}
            </div>
          ))}
        </div>
        {options.length < 10 && (
          <Button type="button" size="sm" variant="secondary" className="mt-2" onClick={() => setOptions((current) => [...current, { text: "", correct: false }])}>
            + {t.quiz.manage.addOption}
          </Button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? <Spinner /> : null}
          {question ? t.quiz.manage.saveQuestion : t.quiz.manage.addQuestion}
        </Button>
        {onCancel && <Button type="button" size="sm" variant="ghost" onClick={onCancel} disabled={busy}>{t.common.cancel}</Button>}
      </div>
    </form>
  );
}

export default function QuizEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const quizId = Number(id);
  const { t } = useI18n();
  const router = useRouter();
  const [quiz, setQuiz] = useState<QuizDetail | null>(null);
  const [stats, setStats] = useState<QuizAdminStats | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [passScore, setPassScore] = useState("60");
  const [timeLimit, setTimeLimit] = useState("");
  const [maxAttempts, setMaxAttempts] = useState("");
  const [availableFrom, setAvailableFrom] = useState("");
  const [availableUntil, setAvailableUntil] = useState("");
  const [shuffle, setShuffle] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const detail = await quizManageApi.get(quizId);
      setQuiz(detail);
      setTitle(detail.title);
      setDescription(detail.description ?? "");
      setCategoryId(detail.category ? String(detail.category.id) : "");
      setPassScore(String(detail.passScore));
      setTimeLimit(detail.timeLimitMinutes ? String(detail.timeLimitMinutes) : "");
      setMaxAttempts(detail.maxAttempts ? String(detail.maxAttempts) : "");
      setAvailableFrom(detail.availableFrom ? detail.availableFrom.slice(0, 16) : "");
      setAvailableUntil(detail.availableUntil ? detail.availableUntil.slice(0, 16) : "");
      setShuffle(detail.shuffleQuestions);
      quizManageApi.stats(quizId).then(setStats).catch(() => undefined);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [quizId, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    quizApi.categories().then(setCategories).catch(() => undefined);
  }, []);

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("settings");
    setMessage(null);
    setError(null);
    try {
      const updated = await quizManageApi.update(quizId, {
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
      setQuiz(updated);
      setMessage(t.quiz.manage.saved);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function togglePublish() {
    if (!quiz) return;
    setBusy("publish");
    setMessage(null);
    setError(null);
    try {
      const updated = quiz.status === "published" ? await quizManageApi.unpublish(quiz.id) : await quizManageApi.publish(quiz.id);
      setQuiz(updated);
      setMessage(quiz.status === "published" ? t.quiz.manage.unpublishedMsg : t.quiz.manage.publishedMsg);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function removeQuestion(questionId: number) {
    if (!window.confirm(t.common.deleteConfirmBody)) return;
    setBusy(`q-${questionId}`);
    setError(null);
    try {
      const updated = await quizManageApi.deleteQuestion(questionId);
      setQuiz(updated);
      setMessage(t.quiz.manage.questionDeleted);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function removeQuiz() {
    setBusy("delete");
    try {
      await quizManageApi.remove(quizId);
      router.push("/quizzes/manage");
    } catch (err) {
      setError(describeApiError(err, t));
      setBusy(null);
      setConfirmDelete(false);
    }
  }

  if (loading && !quiz) {
    return <div className="flex justify-center py-20 text-charcoal" role="status"><Spinner /></div>;
  }

  if (error && !quiz) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="error">{error}</Alert>
        <div><Button href="/quizzes/manage" size="sm" variant="secondary">{t.quiz.manage.title}</Button></div>
      </div>
    );
  }

  if (!quiz) return null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">{t.quiz.manage.editQuiz}</p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink">{quiz.title}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone={quiz.status === "published" ? "dark" : "outline"}>
            {quiz.status === "published" ? t.academy.card.published : t.academy.card.draft}
          </Badge>
          <Button type="button" size="sm" variant="secondary" onClick={() => void togglePublish()} disabled={busy === "publish"}>
            {busy === "publish" ? <Spinner /> : null}
            {quiz.status === "published" ? t.quiz.manage.unpublish : t.quiz.manage.publish}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDelete(true)} className="text-charcoal/70">{t.quiz.manage.deleteQuiz}</Button>
        </div>
      </div>

      {message && <Alert tone="success">{message}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      {stats && (
        <Card>
          <p className="eyebrow">{t.quiz.manage.statsTitle}</p>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <StatTile label={t.quiz.manage.submittedAttempts} value={stats.submittedAttempts} />
            <StatTile label={t.quiz.manage.average} value={`${stats.averagePercentage}%`} />
            <StatTile label={t.quiz.manage.highest} value={`${stats.highestPercentage}%`} />
            <StatTile label={t.quiz.manage.passRate} value={`${stats.passRate}%`} />
          </div>
        </Card>
      )}

      <Card>
        <p className="eyebrow">{t.quiz.detail.overview}</p>
        <form onSubmit={(event) => void saveSettings(event)} className="mt-4 flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t.common.title} htmlFor="edit-quiz-title" required>
              <Input id="edit-quiz-title" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </Field>
            <Field label={t.common.category} htmlFor="edit-quiz-category" optionalLabel={t.common.optional}>
              <Select id="edit-quiz-category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                <option value="">{t.community.feed.noCategory}</option>
                {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </Select>
            </Field>
            <Field label={t.quiz.manage.passScore} htmlFor="edit-quiz-pass">
              <Input id="edit-quiz-pass" type="number" min={0} max={100} value={passScore} onChange={(event) => setPassScore(event.target.value)} />
            </Field>
            <Field label={t.quiz.manage.timeLimitMinutes} htmlFor="edit-quiz-time" hint={t.quiz.manage.noTimeLimit}>
              <Input id="edit-quiz-time" type="number" min={1} max={180} value={timeLimit} onChange={(event) => setTimeLimit(event.target.value)} />
            </Field>
            <Field label={t.quiz.manage.maxAttempts} htmlFor="edit-quiz-max" hint={t.quiz.manage.noMaxAttempts}>
              <Input id="edit-quiz-max" type="number" min={1} max={20} value={maxAttempts} onChange={(event) => setMaxAttempts(event.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t.quiz.manage.availabilityFrom} htmlFor="edit-quiz-from">
                <Input id="edit-quiz-from" type="datetime-local" value={availableFrom} onChange={(event) => setAvailableFrom(event.target.value)} />
              </Field>
              <Field label={t.quiz.manage.availabilityUntil} htmlFor="edit-quiz-until">
                <Input id="edit-quiz-until" type="datetime-local" value={availableUntil} onChange={(event) => setAvailableUntil(event.target.value)} />
              </Field>
            </div>
          </div>
          <Field label={t.quiz.manage.explanation} htmlFor="edit-quiz-description" optionalLabel={t.common.optional}>
            <Textarea id="edit-quiz-description" value={description} onChange={(event) => setDescription(event.target.value)} />
          </Field>
          <label className="flex items-center gap-2 text-[13px] text-charcoal">
            <input type="checkbox" checked={shuffle} onChange={(event) => setShuffle(event.target.checked)} className="h-4 w-4 rounded border-hairline" />
            {t.quiz.manage.shuffle}
          </label>
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={busy === "settings"}>{busy === "settings" ? <Spinner /> : null}{t.common.save}</Button>
          </div>
        </form>
      </Card>

      <Card>
        <p className="eyebrow">{t.quiz.manage.questions}</p>
        {quiz.questions.length === 0 ? (
          <p className="mt-3 text-[13px] text-muted">{t.quiz.manage.emptyEditor}</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {quiz.questions.map((question, index) => (
              <li key={question.id} className="rounded-xl border border-hairline bg-paper p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-ink"><span className="me-2 text-muted ltr-numeric">{index + 1}.</span>{question.question}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <Badge tone="outline">{question.type === "single" ? t.quiz.manage.single : t.quiz.manage.multiple}</Badge>
                      <Badge tone="outline" className="ltr-numeric">{question.points} {t.common.points}</Badge>
                    </div>
                    <ul className="mt-2 flex flex-wrap gap-2 text-[12px]">
                      {question.options.map((option) => (
                        <li key={option.id} className={`rounded-full border px-2.5 py-0.5 ${option.isCorrect ? "border-ink bg-soft font-medium text-ink" : "border-hairline text-charcoal/70"}`}>
                          {option.optionText}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <Button type="button" size="sm" variant="ghost" onClick={() => setEditingId(editingId === question.id ? null : question.id)}>{t.common.edit}</Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => void removeQuestion(question.id)} disabled={busy === `q-${question.id}`} className="text-charcoal/70">
                      {busy === `q-${question.id}` ? <Spinner /> : null}
                      {t.common.delete}
                    </Button>
                  </div>
                </div>
                {editingId === question.id && (
                  <div className="mt-3">
                    <QuestionForm
                      quiz={quiz}
                      question={question}
                      onDone={(updated) => { setQuiz(updated); setEditingId(null); setMessage(t.quiz.manage.questionUpdated); }}
                      onCancel={() => setEditingId(null)}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-5 border-t border-hairline pt-5">
          <p className="text-[13px] font-medium text-charcoal">{t.quiz.manage.addQuestion}</p>
          <div className="mt-3">
            <QuestionForm
              quiz={quiz}
              onDone={(updated) => { setQuiz(updated); setMessage(t.quiz.manage.questionAdded); }}
            />
          </div>
        </div>
      </Card>

      <ConfirmDialog
        open={confirmDelete}
        title={t.common.deleteConfirmTitle}
        body={t.quiz.manage.deleteConfirmBody}
        confirmLabel={t.common.confirmAction}
        cancelLabel={t.common.cancel}
        busy={busy === "delete"}
        onConfirm={() => void removeQuiz()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
