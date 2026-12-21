"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { Textarea } from "@/components/ui/Textarea";
import { aiApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import { describeAiError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import type {
  AiExplainPayload,
  AiFlashcardsPayload,
  AiLanguage,
  AiPlanPayload,
  AiQuizPayload,
  AiStudyItem,
  AiStudyItemSummary,
  AiStudyType,
  AiSummaryPayload,
  AiTranslatePayload,
} from "@/lib/types";
import { inputClasses } from "@/components/ui/Field";
import { Markdown } from "./Markdown";

const TOOLS: AiStudyType[] = ["summary", "quiz", "flashcards", "plan", "explain", "translate"];
const TONES = ["bg-lilac", "bg-aqua", "bg-mist"];

function fill(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

export function StudyTools() {
  const { t, locale } = useI18n();
  const [tool, setTool] = useState<AiStudyType>("summary");
  const [topic, setTopic] = useState("");
  const [text, setText] = useState("");
  const [count, setCount] = useState(8);
  const [difficulty, setDifficulty] = useState("medium");
  const [days, setDays] = useState(7);
  const [minutes, setMinutes] = useState(60);
  const [concept, setConcept] = useState("");
  const [compare, setCompare] = useState("");
  const [target, setTarget] = useState<AiLanguage>("en");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<AiStudyItem | null>(null);
  const [items, setItems] = useState<AiStudyItemSummary[]>([]);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadItems = useCallback(async () => {
    try {
      setItems(await aiApi.studyItems());
    } catch {
      /* keep the previous list */
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadItems();
  }, [loadItems]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);

    const body: Record<string, unknown> = { language: locale };
    if (tool === "summary") Object.assign(body, { topic: topic.trim() || undefined, text: text.trim() || undefined });
    if (tool === "quiz") Object.assign(body, { topic: topic.trim(), text: text.trim() || undefined, count, difficulty });
    if (tool === "flashcards") Object.assign(body, { topic: topic.trim(), text: text.trim() || undefined, count });
    if (tool === "plan") Object.assign(body, { topic: topic.trim(), days, minutes_per_day: minutes });
    if (tool === "explain") Object.assign(body, { concept: concept.trim(), compare_with: compare.trim() || undefined });
    if (tool === "translate") Object.assign(body, { text: text.trim(), target_language: target });

    try {
      const item = await aiApi.generate(tool, body);
      setCurrent(item);
      void loadItems();
    } catch (err) {
      setError(describeAiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function openItem(id: number) {
    setError(null);
    try {
      setCurrent(await aiApi.studyItem(id));
    } catch (err) {
      setError(describeAiError(err, t));
    }
  }

  async function confirmDelete() {
    if (deleteId === null) return;
    setDeleting(true);
    try {
      await aiApi.deleteStudyItem(deleteId);
      setItems((list) => list.filter((item) => item.id !== deleteId));
      if (current?.id === deleteId) setCurrent(null);
    } catch (err) {
      setError(describeAiError(err, t));
    } finally {
      setDeleting(false);
      setDeleteId(null);
    }
  }

  const s = t.ai.study;
  const needsTopic = tool === "quiz" || tool === "flashcards" || tool === "plan";
  const canSubmit =
    (tool === "summary" && (topic.trim() !== "" || text.trim() !== "")) ||
    (needsTopic && topic.trim() !== "") ||
    (tool === "explain" && concept.trim() !== "") ||
    (tool === "translate" && text.trim() !== "");

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink sm:text-3xl">{s.title}</h1>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-6 text-charcoal/70">{s.subtitle}</p>
        </div>
        <Button href="/assistant" variant="secondary" size="sm">
          {t.ai.chat.title}
        </Button>
      </header>

      {current ? (
        <ResultView
          item={current}
          onBack={() => setCurrent(null)}
          onChange={(updated) => setCurrent(updated)}
        />
      ) : (
        <section className="rounded-[2rem] border border-hairline bg-paper p-5 sm:p-8">
          <div role="tablist" aria-label={s.title} className="flex flex-wrap gap-2">
            {TOOLS.map((id) => (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={tool === id}
                onClick={() => {
                  setTool(id);
                  setError(null);
                }}
                className={cn(
                  "rounded-full px-4 py-2 text-[13px] font-semibold transition-colors",
                  tool === id ? "bg-violet-grad text-paper shadow-soft" : "bg-lilac text-charcoal hover:bg-mist",
                )}
              >
                {s.tools[id]}
              </button>
            ))}
          </div>
          <p className="mt-4 text-[13.5px] text-charcoal/65">{s.hints[tool]}</p>

          <form onSubmit={submit} className="mt-6 grid gap-5 sm:grid-cols-2">
            {tool !== "explain" && tool !== "translate" && (
              <Field label={s.topic} htmlFor="st-topic" required={needsTopic} optionalLabel={t.common.optional} className="sm:col-span-2">
                <input id="st-topic" value={topic} maxLength={200} onChange={(e) => setTopic(e.target.value)} placeholder={s.topicPlaceholder} className={inputClasses} />
              </Field>
            )}

            {tool === "explain" && (
              <>
                <Field label={s.concept} htmlFor="st-concept" required>
                  <input id="st-concept" value={concept} maxLength={200} onChange={(e) => setConcept(e.target.value)} className={inputClasses} />
                </Field>
                <Field label={s.compareWith} htmlFor="st-compare" optionalLabel={t.common.optional}>
                  <input id="st-compare" value={compare} maxLength={200} onChange={(e) => setCompare(e.target.value)} className={inputClasses} />
                </Field>
              </>
            )}

            {(tool === "summary" || tool === "quiz" || tool === "flashcards" || tool === "translate") && (
              <Field label={tool === "translate" ? s.textRequired : s.text} htmlFor="st-text" required={tool === "translate"} optionalLabel={t.common.optional} className="sm:col-span-2">
                <Textarea id="st-text" value={text} maxLength={12000} onChange={(e) => setText(e.target.value)} placeholder={s.textPlaceholder} className="min-h-36" />
              </Field>
            )}

            {(tool === "quiz" || tool === "flashcards") && (
              <Field label={s.count} htmlFor="st-count">
                <input id="st-count" type="number" min={tool === "quiz" ? 3 : 5} max={tool === "quiz" ? 15 : 40} value={count} onChange={(e) => setCount(Number(e.target.value))} className={inputClasses} />
              </Field>
            )}
            {tool === "quiz" && (
              <Field label={s.difficulty} htmlFor="st-diff">
                <Select id="st-diff" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                  <option value="easy">{s.easy}</option>
                  <option value="medium">{s.medium}</option>
                  <option value="hard">{s.hard}</option>
                </Select>
              </Field>
            )}
            {tool === "plan" && (
              <>
                <Field label={s.days} htmlFor="st-days">
                  <input id="st-days" type="number" min={1} max={30} value={days} onChange={(e) => setDays(Number(e.target.value))} className={inputClasses} />
                </Field>
                <Field label={s.minutesPerDay} htmlFor="st-min">
                  <input id="st-min" type="number" min={15} max={480} step={15} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className={inputClasses} />
                </Field>
              </>
            )}
            {tool === "translate" && (
              <Field label={s.targetLanguage} htmlFor="st-target">
                <Select id="st-target" value={target} onChange={(e) => setTarget(e.target.value as AiLanguage)}>
                  <option value="ku">{t.languages.ku}</option>
                  <option value="ar">{t.languages.ar}</option>
                  <option value="en">{t.languages.en}</option>
                </Select>
              </Field>
            )}

            <div className="flex items-center gap-3 sm:col-span-2">
              <Button type="submit" variant="accent" size="lg" disabled={busy || !canSubmit}>
                {busy ? (
                  <>
                    <Spinner /> {s.generating}
                  </>
                ) : (
                  s.generate
                )}
              </Button>
            </div>
          </form>

          {error && <Alert tone="error" className="mt-5">{error}</Alert>}
        </section>
      )}

      {error && current && <Alert tone="error">{error}</Alert>}

      <section>
        <h2 className="text-lg font-bold text-ink">{s.saved}</h2>
        {items.length === 0 ? (
          <p className="mt-3 rounded-3xl bg-lilac px-5 py-6 text-[13.5px] text-charcoal/70">{s.noSaved}</p>
        ) : (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item, index) => (
              <li key={item.id} className={cn("flex flex-col rounded-3xl p-5", TONES[index % TONES.length])}>
                <span className="w-fit rounded-full bg-paper px-3 py-1 text-[11px] font-semibold text-violet-deep">{s.tools[item.type]}</span>
                <p className="mt-3 line-clamp-2 text-[15px] font-bold text-ink">{item.title}</p>
                <p className="mt-1 text-[12px] text-charcoal/60">{formatDateTime(item.created_at, locale)}</p>
                <div className="mt-4 flex gap-2">
                  <Button size="sm" variant="primary" onClick={() => void openItem(item.id)}>
                    {s.open}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setDeleteId(item.id)}>
                    {s.delete}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={deleteId !== null}
        title={s.deleteTitle}
        body={s.deleteBody}
        confirmLabel={s.delete}
        cancelLabel={t.common.cancel}
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}

function ResultView({ item, onBack, onChange }: { item: AiStudyItem; onBack: () => void; onChange: (item: AiStudyItem) => void }) {
  const { t } = useI18n();
  const s = t.ai.study;
  const sources = item.payload.sources ?? [];

  return (
    <section className="rounded-[2rem] border border-hairline bg-paper p-5 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="rounded-full bg-lilac px-3 py-1 text-[11.5px] font-semibold text-violet-deep">{s.tools[item.type]}</span>
          <h2 className="mt-3 text-xl font-bold text-ink sm:text-2xl">{item.title}</h2>
        </div>
        <Button variant="secondary" size="sm" onClick={onBack}>
          {s.backToList}
        </Button>
      </div>

      <div className="mt-6">
        {item.type === "summary" && <SummaryView payload={item.payload as AiSummaryPayload} />}
        {item.type === "quiz" && <QuizView item={item} onChange={onChange} />}
        {item.type === "flashcards" && <FlashcardsView item={item} onChange={onChange} />}
        {item.type === "plan" && <PlanView item={item} onChange={onChange} />}
        {item.type === "explain" && <ExplainView payload={item.payload as AiExplainPayload} />}
        {item.type === "translate" && <TranslateView payload={item.payload as AiTranslatePayload} />}
      </div>

      {sources.length > 0 && (
        <div className="mt-6 rounded-2xl bg-aqua/70 px-4 py-3 text-[12.5px]">
          <p className="font-semibold text-charcoal">{s.sourcesUsed}</p>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {sources.map((source) => (
              <li key={`${source.id}-${source.position}`} className="rounded-full bg-paper px-3 py-1 text-charcoal">
                {source.title}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-6 text-[12px] leading-5 text-muted">{s.generalNote}</p>
    </section>
  );
}

function SummaryView({ payload }: { payload: AiSummaryPayload }) {
  const { t } = useI18n();
  const s = t.ai.study;
  return (
    <div className="grid gap-5">
      <div className="rounded-3xl bg-lilac px-5 py-4">
        <Markdown>{payload.summary}</Markdown>
      </div>
      {payload.key_points.length > 0 && (
        <div>
          <h3 className="mb-2 text-[15px] font-bold text-ink">{s.keyPoints}</h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {payload.key_points.map((point) => (
              <li key={point} className="rounded-2xl bg-aqua px-4 py-3 text-[13.5px] leading-6 text-charcoal">
                {point}
              </li>
            ))}
          </ul>
        </div>
      )}
      {payload.terms.length > 0 && (
        <div>
          <h3 className="mb-2 text-[15px] font-bold text-ink">{s.terms}</h3>
          <dl className="grid gap-2 sm:grid-cols-2">
            {payload.terms.map((term) => (
              <div key={term.term} className="rounded-2xl border border-hairline px-4 py-3">
                <dt className="text-[14px] font-bold text-violet-deep">{term.term}</dt>
                <dd className="mt-0.5 text-[13.5px] leading-6 text-charcoal/80">{term.definition}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}

function ExplainView({ payload }: { payload: AiExplainPayload }) {
  const { t } = useI18n();
  const s = t.ai.study;
  return (
    <div className="grid gap-5">
      <div className="rounded-3xl bg-lilac px-5 py-4">
        <Markdown>{payload.explanation}</Markdown>
      </div>
      {payload.example && (
        <div className="rounded-3xl bg-aqua px-5 py-4">
          <h3 className="mb-1 text-[14px] font-bold text-ink">{s.example}</h3>
          <p className="text-[14px] leading-7 text-charcoal">{payload.example}</p>
        </div>
      )}
      {payload.common_mistakes.length > 0 && (
        <div>
          <h3 className="mb-2 text-[15px] font-bold text-ink">{s.commonMistakes}</h3>
          <ul className="list-disc space-y-1.5 ps-6 text-[14px] leading-7 text-charcoal marker:text-violet">
            {payload.common_mistakes.map((mistake) => (
              <li key={mistake}>{mistake}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function TranslateView({ payload }: { payload: AiTranslatePayload }) {
  const { t } = useI18n();
  const s = t.ai.study;
  return (
    <div className="grid gap-5">
      <div className="rounded-3xl bg-lilac px-5 py-4">
        <h3 className="mb-2 text-[14px] font-bold text-ink">{s.translation}</h3>
        <p className="whitespace-pre-wrap text-[14.5px] leading-7 text-charcoal">{payload.translation}</p>
      </div>
      {payload.glossary.length > 0 && (
        <div>
          <h3 className="mb-2 text-[15px] font-bold text-ink">{s.glossary}</h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {payload.glossary.map((entry) => (
              <li key={`${entry.source}-${entry.target}`} className="flex items-center justify-between gap-3 rounded-2xl border border-hairline px-4 py-2.5 text-[13.5px]">
                <span className="text-charcoal">{entry.source}</span>
                <span className="font-semibold text-violet-deep">{entry.target}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function QuizView({ item, onChange }: { item: AiStudyItem; onChange: (item: AiStudyItem) => void }) {
  const { t } = useI18n();
  const s = t.ai.study;
  const payload = item.payload as AiQuizPayload;
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [checked, setChecked] = useState(false);
  const total = payload.questions.length;
  const score = payload.questions.reduce((sum, q, i) => sum + (answers[i] === q.correct_index ? 1 : 0), 0);
  const allAnswered = Object.keys(answers).length === total;
  const last = (payload.progress as { last_score?: number }).last_score;

  async function check() {
    setChecked(true);
    try {
      onChange(await aiApi.saveProgress(item.id, { last_score: Math.round((score / total) * 100) }));
    } catch {
      /* progress is optional */
    }
  }

  return (
    <div className="grid gap-4">
      {typeof last === "number" && !checked && <p className="text-[12.5px] text-muted ltr-numeric">{last}%</p>}
      {payload.questions.map((q, qi) => (
        <fieldset key={q.question} className="rounded-3xl border border-hairline p-5">
          <legend className="px-2 text-[12px] font-bold text-violet-deep">{fill(s.question, { n: qi + 1 })}</legend>
          <p className="text-[15px] font-semibold leading-7 text-ink">{q.question}</p>
          <div className="mt-3 grid gap-2">
            {q.options.map((option, oi) => {
              const picked = answers[qi] === oi;
              const isCorrect = oi === q.correct_index;
              return (
                <label
                  key={option}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 text-[14px] leading-6 transition-colors",
                    !checked && (picked ? "border-violet bg-lilac" : "border-hairline hover:bg-soft"),
                    checked && isCorrect && "border-transparent bg-aqua",
                    checked && picked && !isCorrect && "border-transparent bg-mist line-through decoration-violet/60",
                    checked && !picked && !isCorrect && "border-hairline opacity-70",
                  )}
                >
                  <input type="radio" name={`q-${qi}`} disabled={checked} checked={picked} onChange={() => setAnswers((a) => ({ ...a, [qi]: oi }))} className="mt-1.5 accent-[#8b6cf0]" />
                  <span>{option}</span>
                </label>
              );
            })}
          </div>
          {checked && (
            <div className="mt-3 rounded-2xl bg-lilac px-4 py-3 text-[13.5px] leading-6 text-charcoal">
              <p className="font-bold text-ink">{answers[qi] === q.correct_index ? s.correct : s.wrong}</p>
              {q.explanation && <p className="mt-1">{q.explanation}</p>}
            </div>
          )}
        </fieldset>
      ))}

      <div className="flex flex-wrap items-center gap-3">
        {!checked ? (
          <>
            <Button variant="accent" onClick={() => void check()} disabled={!allAnswered}>
              {s.checkAnswers}
            </Button>
            {!allAnswered && <span className="text-[12.5px] text-muted">{s.answerAll}</span>}
          </>
        ) : (
          <>
            <span className="rounded-full bg-violet-grad px-5 py-2 text-[14px] font-bold text-paper ltr-numeric">{fill(s.score, { score, total })}</span>
            <Button
              variant="secondary"
              onClick={() => {
                setAnswers({});
                setChecked(false);
              }}
            >
              {s.retake}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function FlashcardsView({ item, onChange }: { item: AiStudyItem; onChange: (item: AiStudyItem) => void }) {
  const { t } = useI18n();
  const s = t.ai.study;
  const payload = item.payload as AiFlashcardsPayload;
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<number[]>((payload.progress as { known?: number[] }).known ?? []);
  const total = payload.cards.length;
  const card = payload.cards[index];

  async function mark(value: boolean) {
    const next = value ? Array.from(new Set([...known, index])) : known.filter((k) => k !== index);
    setKnown(next);
    setFlipped(false);
    setIndex((i) => (i + 1 < total ? i + 1 : 0));
    try {
      onChange(await aiApi.saveProgress(item.id, { known: next }));
    } catch {
      /* progress is optional */
    }
  }

  return (
    <div className="mx-auto grid max-w-xl gap-4">
      <p className="text-center text-[12.5px] font-semibold text-muted ltr-numeric">
        {fill(s.card, { n: index + 1, total })} · {fill(s.knownCount, { known: known.length, total })}
      </p>
      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        aria-live="polite"
        className={cn("flex min-h-60 flex-col items-center justify-center rounded-[2rem] px-8 py-10 text-center transition-colors", flipped ? "bg-aqua" : "bg-lilac")}
      >
        <span className="mb-3 rounded-full bg-paper px-3 py-1 text-[11px] font-bold text-violet-deep">{flipped ? s.cardBack : s.cardFront}</span>
        <span className="text-[18px] font-semibold leading-8 text-ink">{flipped ? card.back : card.front}</span>
        {!flipped && <span className="mt-5 text-[12.5px] text-muted">{s.flip}</span>}
      </button>
      <div className="flex justify-center gap-3">
        <Button variant="secondary" onClick={() => void mark(false)}>
          {s.unknown}
        </Button>
        <Button variant="accent" onClick={() => void mark(true)}>
          {s.known}
        </Button>
      </div>
    </div>
  );
}

function PlanView({ item, onChange }: { item: AiStudyItem; onChange: (item: AiStudyItem) => void }) {
  const { t } = useI18n();
  const s = t.ai.study;
  const payload = item.payload as AiPlanPayload;
  const [done, setDone] = useState<string[]>((payload.progress as { done?: string[] }).done ?? []);
  const totalTasks = payload.days.reduce((sum, day) => sum + day.tasks.length, 0);

  async function toggle(key: string) {
    const next = done.includes(key) ? done.filter((k) => k !== key) : [...done, key];
    setDone(next);
    try {
      onChange(await aiApi.saveProgress(item.id, { done: next }));
    } catch {
      /* progress is optional */
    }
  }

  return (
    <div className="grid gap-4">
      {payload.goal && <p className="rounded-3xl bg-lilac px-5 py-4 text-[14.5px] leading-7 text-charcoal">{payload.goal}</p>}
      <p className="text-[12.5px] font-semibold text-muted ltr-numeric">{fill(s.tasksDone, { done: done.length, total: totalTasks })}</p>
      <ol className="grid gap-3">
        {payload.days.map((day) => (
          <li key={day.day} className="rounded-3xl border border-hairline p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[15px] font-bold text-ink">
                {s.day} {day.day}: <span className="font-semibold text-violet-deep">{day.focus}</span>
              </h3>
              {day.minutes > 0 && <span className="rounded-full bg-aqua px-3 py-1 text-[11.5px] font-semibold text-charcoal ltr-numeric">{day.minutes} {s.minutes}</span>}
            </div>
            <ul className="mt-3 grid gap-2">
              {day.tasks.map((task, ti) => {
                const key = `d${day.day}t${ti}`;
                const checked = done.includes(key);
                return (
                  <li key={key}>
                    <label className="flex cursor-pointer items-start gap-3 rounded-2xl px-3 py-2 text-[14px] leading-6 hover:bg-soft">
                      <input type="checkbox" checked={checked} onChange={() => void toggle(key)} className="mt-1.5 accent-[#8b6cf0]" />
                      <span className={cn(checked && "text-muted line-through")}>{task}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
