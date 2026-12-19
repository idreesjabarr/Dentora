"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { caseAuthoringApi, ApiError } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import { cn } from "@/lib/cn";
import type { CaseCategory, CaseImage, CaseSpecialty, CaseStep, CaseTag, ClinicalCaseDetail } from "@/lib/types";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { Textarea } from "@/components/ui/Textarea";
import { RichTextEditor } from "./RichTextEditor";

const STEP_KEYS = ["basic", "classification", "overview", "examination", "diagnostics", "planning", "procedure", "outcome", "images", "discussion", "consent", "preview"] as const;
const EXAM_KEYS = ["extraoral", "intraoral", "soft_tissue", "hard_tissue", "periodontal", "occlusal"] as const;
const PLANNING_KEYS = ["objectives", "options", "rationale", "considerations", "limitations"] as const;
const OUTCOME_KEYS = ["immediate", "followup", "observations", "complications"] as const;
const MEDIA_TYPE_KEYS = ["intraoral_photo", "extraoral_photo", "periapical_radiograph", "panoramic_radiograph", "bitewing", "cbct", "dental_model", "procedure_photo", "illustration", "diagram"] as const;

interface CaseWizardProps {
  caseId: number | null;
  initial: ClinicalCaseDetail | null;
  specialties: CaseSpecialty[];
  categories: CaseCategory[];
  tags: CaseTag[];
  onSaved?: (updated: ClinicalCaseDetail) => void;
}

export function CaseWizard({ caseId: initialCaseId, initial, specialties, categories, tags, onSaved }: CaseWizardProps) {
  const { t } = useI18n();
  const router = useRouter();
  const [caseId, setCaseId] = useState<number | null>(initialCaseId);
  const [current, setCurrent] = useState<ClinicalCaseDetail | null>(initial);
  const [step, setStep] = useState(0);
  const [language, setLanguage] = useState<string>(initial?.language ?? "ku");
  const [titles, setTitles] = useState({ ku: initial?.titles.ku ?? "", ar: initial?.titles.ar ?? "", en: initial?.titles.en ?? "" });
  const [summaries, setSummaries] = useState({ ku: initial?.summaries.ku ?? "", ar: initial?.summaries.ar ?? "", en: initial?.summaries.en ?? "" });
  const [specialtyId, setSpecialtyId] = useState<string>(initial?.specialty?.id ? String(initial.specialty.id) : "");
  const [categoryId, setCategoryId] = useState<string>(initial?.category?.id ? String(initial.category.id) : "");
  const [difficulty, setDifficulty] = useState<string>(initial?.difficulty ?? "intermediate");
  const [tagIds, setTagIds] = useState<number[]>(initial?.tags.map((tag) => tag.id) ?? []);
  const [diagnosis, setDiagnosis] = useState(initial?.diagnosis ?? "");
  const [keywords, setKeywords] = useState(initial?.keywords ?? "");
  const [overview, setOverview] = useState(initial?.overview ?? "");
  const [chiefComplaint, setChiefComplaint] = useState(initial?.chiefComplaint ?? "");
  const [history, setHistory] = useState(initial?.history ?? "");
  const [examination, setExamination] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    EXAM_KEYS.forEach((key) => { out[key] = initial?.examination?.[key] ?? ""; });
    return out;
  });
  const [diagnostics, setDiagnostics] = useState({
    clinical_findings: initial?.diagnostics?.clinical_findings ?? "",
    radiographic_findings: initial?.diagnostics?.radiographic_findings ?? "",
    observations: initial?.diagnostics?.observations ?? "",
    final_diagnosis: initial?.diagnostics?.final_diagnosis ?? "",
    differential: (initial?.diagnostics?.differential ?? []).join("\n"),
  });
  const [planning, setPlanning] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    PLANNING_KEYS.forEach((key) => { out[key] = initial?.treatmentPlanning?.[key] ?? ""; });
    return out;
  });
  const [outcome, setOutcome] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    OUTCOME_KEYS.forEach((key) => { out[key] = initial?.outcome?.[key] ?? ""; });
    return out;
  });
  const [discussion, setDiscussion] = useState(initial?.discussion ?? "");
  const [learningPoints, setLearningPoints] = useState((initial?.learningPoints ?? []).join("\n"));
  const [references, setReferences] = useState(Array.from(initial?.references ?? []).map((ref) => ({ label: ref.label ?? "", citation: ref.citation ?? "", url: ref.url ?? "" })));
  const [consent, setConsent] = useState(initial?.consentConfirmed ?? false);
  const [steps, setSteps] = useState<CaseStep[]>(initial?.steps ?? []);
  const [images, setImages] = useState<CaseImage[]>(initial?.images ?? []);
  const [newStepTitle, setNewStepTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadMeta, setUploadMeta] = useState({ media_type: "intraoral_photo", caption: "", stage: "", step_id: "" });
  const [uploading, setUploading] = useState(false);
  const [imageDelete, setImageDelete] = useState<CaseImage | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const locked = current ? !current.permissions.canEdit : false;
  const canSubmitNow = current?.permissions.canSubmit ?? true;

  const payload = useMemo(() => ({
    language,
    title_ku: titles.ku.trim() || null,
    title_ar: titles.ar.trim() || null,
    title_en: titles.en.trim() || null,
    summary_ku: summaries.ku.trim() || null,
    summary_ar: summaries.ar.trim() || null,
    summary_en: summaries.en.trim() || null,
    specialty_id: specialtyId ? Number(specialtyId) : null,
    category_id: categoryId ? Number(categoryId) : null,
    difficulty,
    diagnosis: diagnosis.trim() || null,
    keywords: keywords.trim() || null,
    tag_ids: tagIds,
    overview,
    chief_complaint: chiefComplaint,
    history,
    examination: { ...examination },
    diagnostics: {
      clinical_findings: diagnostics.clinical_findings,
      radiographic_findings: diagnostics.radiographic_findings,
      observations: diagnostics.observations,
      final_diagnosis: diagnostics.final_diagnosis,
      differential: diagnostics.differential.split("\n").map((line) => line.trim()).filter((line) => line !== ""),
    },
    treatment_planning: { ...planning },
    outcome: { ...outcome },
    discussion,
    learning_points: learningPoints.split("\n").map((line) => line.trim()).filter((line) => line !== ""),
    references: references
      .map((ref) => ({ label: ref.label.trim() || null, citation: ref.citation.trim() || null, url: ref.url.trim() || null }))
      .filter((ref) => ref.label || ref.citation || ref.url),
    consent_confirmed: consent,
  }), [language, titles, summaries, specialtyId, categoryId, difficulty, diagnosis, keywords, tagIds, overview, chiefComplaint, history, examination, diagnostics, planning, outcome, discussion, learningPoints, references, consent]);

  function validationError(): string | null {
    if (!titles.ku.trim() && !titles.ar.trim() && !titles.en.trim()) return t.cases.authoring.validation.titleRequired;
    return null;
  }

  async function saveDraft(showMessage = true): Promise<ClinicalCaseDetail | null> {
    const invalid = validationError();
    if (invalid) {
      setError(invalid);
      setStep(0);
      return null;
    }
    setSaving(true);
    setError(null);
    if (showMessage) setMessage(null);
    try {
      let result: ClinicalCaseDetail;
      if (caseId === null) {
        result = await caseAuthoringApi.create(payload);
        setCaseId(result.id);
        // Update the address without remounting the wizard so the current step and inputs survive.
        if (typeof window !== "undefined") {
          window.history.replaceState(null, "", `/dashboard/cases/${result.id}/edit`);
        }
      } else {
        result = await caseAuthoringApi.update(caseId, payload);
      }
      setCurrent(result);
      onSaved?.(result);
      if (showMessage) setMessage(t.cases.authoring.savedDraft);
      return result;
    } catch (err) {
      if (err instanceof ApiError && err.code === "VALIDATION_ERROR") {
        const first = Object.values(err.errors)[0];
        setError(first?.[0] ?? t.cases.authoring.saveFailed);
      } else {
        setError(describeApiError(err, t));
      }
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function nextStep() {
    if (step >= STEP_KEYS.length - 1) return;
    const saved = await saveDraft(false);
    if (!saved && !locked) return;
    setStep((s) => Math.min(STEP_KEYS.length - 1, s + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit() {
    if (caseId === null) {
      const saved = await saveDraft(false);
      if (!saved) return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await saveDraft(false);
      await caseAuthoringApi.submit(caseId as number);
      router.push("/dashboard/cases");
    } catch (err) {
      if (err instanceof ApiError && err.code === "VALIDATION_ERROR") {
        const messages = Object.values(err.errors).flat();
        setError(messages.join(" "));
      } else {
        setError(describeApiError(err, t));
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function refreshCase() {
    if (caseId === null) return;
    try {
      const fresh = await caseAuthoringApi.get(caseId);
      setCurrent(fresh);
      setSteps(fresh.steps);
      setImages(fresh.images);
    } catch {
      // keep local state
    }
  }

  // ----- Steps -----
  async function addStep() {
    if (caseId === null) {
      const saved = await saveDraft(false);
      if (!saved) return;
    }
    if (!newStepTitle.trim()) return;
    try {
      await caseAuthoringApi.createStep(caseId as number, { title: newStepTitle.trim() });
      setNewStepTitle("");
      await refreshCase();
    } catch (err) {
      setError(describeApiError(err, t));
    }
  }

  async function saveStep(step: CaseStep, updates: { title?: string; description?: string }) {
    if (caseId === null) return;
    try {
      await caseAuthoringApi.updateStep(caseId, step.id, updates);
    } catch (err) {
      setError(describeApiError(err, t));
    }
  }

  async function moveStep(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    const reordered = [...steps];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    setSteps(reordered);
    if (caseId !== null) {
      try {
        await caseAuthoringApi.reorderSteps(caseId, reordered.map((s) => s.id));
      } catch (err) {
        setError(describeApiError(err, t));
      }
    }
  }

  async function deleteStep(stepId: number) {
    if (caseId === null) return;
    try {
      await caseAuthoringApi.deleteStep(caseId, stepId);
      await refreshCase();
    } catch (err) {
      setError(describeApiError(err, t));
    }
  }

  // ----- Images -----
  async function uploadImage(event: FormEvent) {
    event.preventDefault();
    if (!uploadFile) return;
    if (uploadFile.size > 8 * 1024 * 1024) {
      setError(t.cases.authoring.images.tooLarge);
      return;
    }
    if (caseId === null) {
      const saved = await saveDraft(false);
      if (!saved) return;
    }
    setUploading(true);
    setError(null);
    try {
      await caseAuthoringApi.uploadImage(caseId as number, uploadFile, {
        media_type: uploadMeta.media_type,
        caption: uploadMeta.caption.trim() || null,
        stage: uploadMeta.stage.trim() || null,
        step_id: uploadMeta.step_id ? Number(uploadMeta.step_id) : null,
      });
      setUploadFile(null);
      setUploadMeta({ media_type: "intraoral_photo", caption: "", stage: "", step_id: "" });
      if (fileRef.current) fileRef.current.value = "";
      setMessage(t.cases.authoring.images.uploaded);
      await refreshCase();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setUploading(false);
    }
  }

  async function updateImageMeta(image: CaseImage, updates: { media_type?: string; caption?: string | null; stage?: string | null; step_id?: number | null }) {
    if (caseId === null) return;
    try {
      const updated = await caseAuthoringApi.updateImage(caseId, image.id, updates);
      setImages((list) => list.map((item) => (item.id === image.id ? { ...item, ...updated } : item)));
    } catch (err) {
      setError(describeApiError(err, t));
    }
  }

  async function moveImage(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= images.length) return;
    const reordered = [...images];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    setImages(reordered);
    if (caseId !== null) {
      try {
        await caseAuthoringApi.reorderImages(caseId, reordered.map((img) => img.id));
      } catch (err) {
        setError(describeApiError(err, t));
      }
    }
  }

  async function confirmDeleteImage() {
    if (!imageDelete || caseId === null) return;
    try {
      await caseAuthoringApi.deleteImage(caseId, imageDelete.id);
      setImageDelete(null);
      setMessage(t.cases.authoring.images.removed);
      await refreshCase();
    } catch (err) {
      setError(describeApiError(err, t));
    }
  }

  function setExamField(key: string, value: string) {
    setExamination((currentExam) => ({ ...currentExam, [key]: value }));
  }

  if (locked && current) {
    return (
      <Card>
        <Alert tone="neutral">{t.cases.review.subtitle}</Alert>
        <p className="mt-3 text-[13.5px] text-charcoal/70">{t.cases.status[current.status]}</p>
        <div className="mt-4 flex gap-2">
          <Button href={`/dashboard/cases/${current.id}/preview`} size="sm">{t.cases.authoring.previewAction}</Button>
          <Button href="/dashboard/cases" size="sm" variant="secondary">{t.common.back}</Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="eyebrow">{t.cases.authoring.edit}</p>
        <h2 className="mt-1.5 text-2xl font-medium tracking-tight text-ink">{t.cases.authoring.newCase}</h2>
      </div>

      <nav aria-label={t.cases.authoring.edit} className="-mx-1 flex gap-1.5 overflow-x-auto pb-2">
        {STEP_KEYS.map((key, index) => (
          <button
            key={key}
            type="button"
            onClick={() => setStep(index)}
            aria-current={index === step ? "step" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-medium whitespace-nowrap transition-colors",
              index === step ? "border-ink bg-ink text-paper" : "border-hairline bg-paper text-charcoal/70 hover:border-charcoal/30",
            )}
          >
            <span className="ltr-numeric">{index + 1}</span>
            {t.cases.authoring.steps[key]}
          </button>
        ))}
      </nav>

      {message && <Alert tone="success">{message}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      <Card className="flex flex-col gap-5">
        {STEP_KEYS[step] === "basic" && (
          <>
            <Field label={t.cases.authoring.fields.language} htmlFor="case-language" required>
              <Select id="case-language" value={language} onChange={(event) => setLanguage(event.target.value)}>
                <option value="ku">{t.languages.ku}</option>
                <option value="ar">{t.languages.ar}</option>
                <option value="en">{t.languages.en}</option>
              </Select>
            </Field>
            {(["ku", "ar", "en"] as const).map((lang) => (
              <Field
                key={lang}
                label={`${t.cases.authoring.fields.title} — ${t.languages[lang]}`}
                htmlFor={`case-title-${lang}`}
                required={lang === language}
                hint={lang === language ? t.cases.authoring.fields.titleHint : undefined}
              >
                <Input id={`case-title-${lang}`} value={titles[lang]} onChange={(event) => setTitles((currentTitles) => ({ ...currentTitles, [lang]: event.target.value }))} maxLength={220} dir="auto" />
              </Field>
            ))}
            {(["ku", "ar", "en"] as const).map((lang) => (
              <Field key={lang} label={`${t.cases.authoring.fields.summary} — ${t.languages[lang]}`} htmlFor={`case-summary-${lang}`}>
                <Textarea id={`case-summary-${lang}`} value={summaries[lang]} onChange={(event) => setSummaries((currentSummaries) => ({ ...currentSummaries, [lang]: event.target.value }))} maxLength={2000} rows={2} dir="auto" />
              </Field>
            ))}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t.cases.authoring.fields.diagnosis} htmlFor="case-diagnosis">
                <Input id="case-diagnosis" value={diagnosis} onChange={(event) => setDiagnosis(event.target.value)} maxLength={255} dir="auto" />
              </Field>
              <Field label={t.cases.authoring.fields.keywords} htmlFor="case-keywords" hint={t.cases.authoring.fields.keywordsHint}>
                <Input id="case-keywords" value={keywords} onChange={(event) => setKeywords(event.target.value)} maxLength={500} dir="auto" />
              </Field>
            </div>
          </>
        )}

        {STEP_KEYS[step] === "classification" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t.cases.authoring.fields.specialty} htmlFor="case-specialty">
                <Select id="case-specialty" value={specialtyId} onChange={(event) => setSpecialtyId(event.target.value)}>
                  <option value="">—</option>
                  {specialties.map((item) => (
                    <option key={item.id} value={item.id} disabled={item.isActive === false}>{item.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t.cases.authoring.fields.category} htmlFor="case-category">
                <Select id="case-category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                  <option value="">—</option>
                  {categories.map((item) => (
                    <option key={item.id} value={item.id} disabled={item.isActive === false}>{item.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t.cases.authoring.fields.difficulty} htmlFor="case-difficulty">
                <Select id="case-difficulty" value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
                  {(["beginner", "intermediate", "advanced"] as const).map((value) => (
                    <option key={value} value={value}>{t.cases.difficulty[value]}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <fieldset>
              <legend className="text-[13px] font-medium text-charcoal">{t.cases.authoring.fields.tags}</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {tags.map((tag) => {
                  const checked = tagIds.includes(tag.id);
                  return (
                    <label key={tag.id} className={cn("inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px]", checked ? "border-ink bg-ink text-paper" : "border-hairline bg-paper text-charcoal hover:border-charcoal/30")}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => setTagIds((currentTags) => (checked ? currentTags.filter((id) => id !== tag.id) : [...currentTags, tag.id]))}
                        className="sr-only"
                      />
                      #{tag.name}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </>
        )}

        {STEP_KEYS[step] === "overview" && (
          <>
            <Field label={t.cases.authoring.fields.overview} htmlFor="case-overview" hint={t.cases.authoring.fields.overviewHint} required>
              <RichTextEditor id="case-overview" value={overview} onChange={setOverview} placeholder={t.cases.authoring.fields.overview} minHeight="min-h-40" label={t.cases.authoring.fields.overview} />
            </Field>
            <Field label={t.cases.authoring.fields.chiefComplaint} htmlFor="case-chief" hint={t.cases.authoring.fields.chiefComplaintHint}>
              <RichTextEditor id="case-chief" value={chiefComplaint} onChange={setChiefComplaint} placeholder={t.cases.authoring.fields.chiefComplaint} label={t.cases.authoring.fields.chiefComplaint} />
            </Field>
            <Field label={t.cases.authoring.fields.history} htmlFor="case-history" hint={t.cases.authoring.fields.historyHint}>
              <RichTextEditor id="case-history" value={history} onChange={setHistory} placeholder={t.cases.authoring.fields.history} label={t.cases.authoring.fields.history} />
            </Field>
          </>
        )}

        {STEP_KEYS[step] === "examination" && (
          <>
            <p className="text-[12.5px] text-charcoal/65">{t.cases.authoring.fields.examinationHint}</p>
            {EXAM_KEYS.map((key) => (
              <Field key={key} label={t.cases.detail.examinationFields[key]} htmlFor={`case-exam-${key}`}>
                <RichTextEditor id={`case-exam-${key}`} value={examination[key] ?? ""} onChange={(html) => setExamField(key, html)} label={t.cases.detail.examinationFields[key]} />
              </Field>
            ))}
          </>
        )}

        {STEP_KEYS[step] === "diagnostics" && (
          <>
            <Field label={t.cases.detail.diagnosticsFields.clinical_findings} htmlFor="case-diag-clinical">
              <RichTextEditor id="case-diag-clinical" value={diagnostics.clinical_findings} onChange={(html) => setDiagnostics((d) => ({ ...d, clinical_findings: html }))} label={t.cases.detail.diagnosticsFields.clinical_findings} />
            </Field>
            <Field label={t.cases.detail.diagnosticsFields.radiographic_findings} htmlFor="case-diag-radio">
              <RichTextEditor id="case-diag-radio" value={diagnostics.radiographic_findings} onChange={(html) => setDiagnostics((d) => ({ ...d, radiographic_findings: html }))} label={t.cases.detail.diagnosticsFields.radiographic_findings} />
            </Field>
            <Field label={t.cases.detail.diagnosticsFields.observations} htmlFor="case-diag-obs">
              <RichTextEditor id="case-diag-obs" value={diagnostics.observations} onChange={(html) => setDiagnostics((d) => ({ ...d, observations: html }))} label={t.cases.detail.diagnosticsFields.observations} />
            </Field>
            <Field label={t.cases.detail.diagnosticsFields.differential} htmlFor="case-diag-diff" hint={t.cases.authoring.fields.learningPointsHint}>
              <Textarea id="case-diag-diff" value={diagnostics.differential} onChange={(event) => setDiagnostics((d) => ({ ...d, differential: event.target.value }))} rows={4} dir="auto" />
            </Field>
            <Field label={t.cases.detail.diagnosticsFields.final_diagnosis} htmlFor="case-diag-final">
              <RichTextEditor id="case-diag-final" value={diagnostics.final_diagnosis} onChange={(html) => setDiagnostics((d) => ({ ...d, final_diagnosis: html }))} minHeight="min-h-20" label={t.cases.detail.diagnosticsFields.final_diagnosis} />
            </Field>
          </>
        )}

        {STEP_KEYS[step] === "planning" && (
          <>
            {PLANNING_KEYS.map((key) => (
              <Field key={key} label={t.cases.detail.treatmentFields[key]} htmlFor={`case-plan-${key}`}>
                <RichTextEditor id={`case-plan-${key}`} value={planning[key] ?? ""} onChange={(html) => setPlanning((plan) => ({ ...plan, [key]: html }))} label={t.cases.detail.treatmentFields[key]} />
              </Field>
            ))}
          </>
        )}

        {STEP_KEYS[step] === "procedure" && (
          <>
            <div>
              <p className="text-[13px] font-medium text-charcoal">{t.cases.authoring.stepsEditor.title}</p>
              <p className="mt-1 text-[12px] text-muted">{t.cases.authoring.stepsEditor.hint}</p>
            </div>
            {steps.length === 0 && <p className="text-[13px] text-charcoal/65">{t.cases.authoring.stepsEditor.empty}</p>}
            <ol className="flex flex-col gap-4">
              {steps.map((item, index) => (
                <li key={item.id} className="rounded-xl border border-hairline bg-soft/40 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted ltr-numeric">{t.cases.detail.step} {index + 1}</span>
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => void moveStep(index, -1)} disabled={index === 0} className="rounded-full border border-hairline px-2.5 py-1 text-[11px] text-charcoal disabled:opacity-40" aria-label={t.cases.authoring.stepsEditor.moveUp}>↑</button>
                      <button type="button" onClick={() => void moveStep(index, 1)} disabled={index === steps.length - 1} className="rounded-full border border-hairline px-2.5 py-1 text-[11px] text-charcoal disabled:opacity-40" aria-label={t.cases.authoring.stepsEditor.moveDown}>↓</button>
                      <button type="button" onClick={() => void deleteStep(item.id)} className="rounded-full border border-hairline px-2.5 py-1 text-[11px] text-charcoal hover:border-charcoal/40">{t.cases.authoring.stepsEditor.remove}</button>
                    </div>
                  </div>
                  <Field label={t.cases.authoring.stepsEditor.stepTitle} htmlFor={`step-title-${item.id}`} className="mt-3">
                    <Input
                      id={`step-title-${item.id}`}
                      defaultValue={item.title}
                      onBlur={(event) => { if (event.target.value.trim() && event.target.value !== item.title) void saveStep(item, { title: event.target.value.trim() }); }}
                      maxLength={200}
                      dir="auto"
                    />
                  </Field>
                  <Field label={t.cases.authoring.stepsEditor.stepDescription} htmlFor={`step-desc-${item.id}`} className="mt-3">
                    <RichTextEditor
                      id={`step-desc-${item.id}`}
                      value={item.description ?? ""}
                      onChange={(html) => setSteps((list) => list.map((s) => (s.id === item.id ? { ...s, description: html } : s)))}
                      minHeight="min-h-20"
                      label={t.cases.authoring.stepsEditor.stepDescription}
                    />
                  </Field>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void saveStep(item, { title: item.title, description: item.description ?? "" })}
                      className="rounded-full border border-hairline bg-paper px-3 py-1 text-[11.5px] font-medium text-ink hover:border-charcoal/40"
                    >
                      {t.cases.admin.save}
                    </button>
                    {images.filter((img) => img.stepId === item.id).map((img) => (
                      <span key={img.id} className="inline-flex items-center gap-2 rounded-full border border-hairline bg-paper px-2 py-0.5 text-[11px] text-charcoal/75">
                        <img src={img.thumbnailUrl} alt="" className="h-5 w-6 rounded object-cover" />
                        {img.caption || t.cases.gallery.image}
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ol>
            <div className="flex flex-col gap-2 rounded-xl border border-dashed border-hairline p-4 sm:flex-row sm:items-end">
              <Field label={t.cases.authoring.stepsEditor.stepTitle} htmlFor="new-step-title" className="sm:flex-1">
                <Input id="new-step-title" value={newStepTitle} onChange={(event) => setNewStepTitle(event.target.value)} maxLength={200} dir="auto" />
              </Field>
              <Button type="button" size="sm" onClick={() => void addStep()} disabled={!newStepTitle.trim()}>{t.cases.authoring.stepsEditor.add}</Button>
            </div>
          </>
        )}

        {STEP_KEYS[step] === "outcome" && (
          <>
            {OUTCOME_KEYS.map((key) => (
              <Field key={key} label={t.cases.detail.outcomeFields[key]} htmlFor={`case-outcome-${key}`}>
                <RichTextEditor id={`case-outcome-${key}`} value={outcome[key] ?? ""} onChange={(html) => setOutcome((out) => ({ ...out, [key]: html }))} label={t.cases.detail.outcomeFields[key]} />
              </Field>
            ))}
          </>
        )}

        {STEP_KEYS[step] === "images" && (
          <>
            <div>
              <p className="text-[13px] font-medium text-charcoal">{t.cases.authoring.images.title}</p>
              <p className="mt-1 text-[12px] text-charcoal/65">{t.cases.authoring.images.hint}</p>
              <p className="mt-1 text-[12px] font-medium text-charcoal/80">{t.cases.authoring.images.privacyNote}</p>
            </div>
            <form onSubmit={(event) => void uploadImage(event)} className="grid gap-3 rounded-xl border border-hairline bg-soft/40 p-4 sm:grid-cols-2">
              <Field label={t.cases.authoring.images.mediaType} htmlFor="upload-type">
                <Select id="upload-type" value={uploadMeta.media_type} onChange={(event) => setUploadMeta((meta) => ({ ...meta, media_type: event.target.value }))}>
                  {MEDIA_TYPE_KEYS.map((key) => <option key={key} value={key}>{t.cases.mediaTypes[key]}</option>)}
                </Select>
              </Field>
              <Field label={t.cases.authoring.images.step} htmlFor="upload-step">
                <Select id="upload-step" value={uploadMeta.step_id} onChange={(event) => setUploadMeta((meta) => ({ ...meta, step_id: event.target.value }))}>
                  <option value="">{t.cases.authoring.images.noStep}</option>
                  {steps.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                </Select>
              </Field>
              <Field label={t.cases.authoring.images.caption} htmlFor="upload-caption">
                <Input id="upload-caption" value={uploadMeta.caption} onChange={(event) => setUploadMeta((meta) => ({ ...meta, caption: event.target.value }))} maxLength={400} dir="auto" />
              </Field>
              <Field label={t.cases.authoring.images.stage} htmlFor="upload-stage">
                <Input id="upload-stage" value={uploadMeta.stage} onChange={(event) => setUploadMeta((meta) => ({ ...meta, stage: event.target.value }))} maxLength={80} dir="auto" />
              </Field>
              <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
                <input
                  ref={fileRef}
                  id="upload-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => setUploadFile(event.target.files?.[0] ?? null)}
                  className="text-[12px] text-charcoal file:me-3 file:rounded-full file:border file:border-hairline file:bg-paper file:px-3 file:py-1.5 file:text-[12px] file:font-medium file:text-ink"
                  aria-label={t.cases.authoring.images.upload}
                />
                <Button type="submit" size="sm" disabled={uploading || !uploadFile}>
                  {uploading ? <Spinner /> : null}
                  {uploading ? t.cases.authoring.images.uploading : t.cases.authoring.images.upload}
                </Button>
              </div>
            </form>

            {images.length === 0 ? (
              <p className="text-[13px] text-charcoal/65">{t.cases.authoring.images.empty}</p>
            ) : (
              <ol className="flex flex-col gap-3">
                {images.map((img, index) => (
                  <li key={img.id} className="grid gap-3 rounded-xl border border-hairline p-3 sm:grid-cols-[7rem_1fr]">
                    <img src={img.thumbnailUrl} alt={img.caption || ""} className="h-24 w-full rounded-lg object-cover" />
                    <div className="flex flex-col gap-2">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Select
                          aria-label={t.cases.authoring.images.mediaType}
                          defaultValue={img.mediaType}
                          onChange={(event) => void updateImageMeta(img, { media_type: event.target.value })}
                          className="h-9 text-[12px]"
                        >
                          {MEDIA_TYPE_KEYS.map((key) => <option key={key} value={key}>{t.cases.mediaTypes[key]}</option>)}
                        </Select>
                        <Select
                          aria-label={t.cases.authoring.images.step}
                          defaultValue={img.stepId ? String(img.stepId) : ""}
                          onChange={(event) => void updateImageMeta(img, { step_id: event.target.value ? Number(event.target.value) : null })}
                          className="h-9 text-[12px]"
                        >
                          <option value="">{t.cases.authoring.images.noStep}</option>
                          {steps.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                        </Select>
                        <Input
                          aria-label={t.cases.authoring.images.caption}
                          defaultValue={img.caption ?? ""}
                          placeholder={t.cases.authoring.images.caption}
                          onBlur={(event) => { if (event.target.value !== (img.caption ?? "")) void updateImageMeta(img, { caption: event.target.value.trim() || null }); }}
                          className="h-9 text-[12px]"
                          dir="auto"
                        />
                        <Input
                          aria-label={t.cases.authoring.images.stage}
                          defaultValue={img.stage ?? ""}
                          placeholder={t.cases.authoring.images.stage}
                          onBlur={(event) => { if (event.target.value !== (img.stage ?? "")) void updateImageMeta(img, { stage: event.target.value.trim() || null }); }}
                          className="h-9 text-[12px]"
                          dir="auto"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
                        <button type="button" onClick={() => void moveImage(index, -1)} disabled={index === 0} className="rounded-full border border-hairline px-2 py-0.5 disabled:opacity-40" aria-label={t.cases.authoring.images.moveUp}>↑</button>
                        <button type="button" onClick={() => void moveImage(index, 1)} disabled={index === images.length - 1} className="rounded-full border border-hairline px-2 py-0.5 disabled:opacity-40" aria-label={t.cases.authoring.images.moveDown}>↓</button>
                        <button type="button" onClick={() => setImageDelete(img)} className="rounded-full border border-hairline px-2.5 py-0.5 text-charcoal hover:border-charcoal/40">{t.cases.authoring.images.remove}</button>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}

        {STEP_KEYS[step] === "discussion" && (
          <>
            <Field label={t.cases.authoring.fields.discussionText} htmlFor="case-discussion">
              <RichTextEditor id="case-discussion" value={discussion} onChange={setDiscussion} label={t.cases.authoring.fields.discussionText} minHeight="min-h-40" />
            </Field>
            <Field label={t.cases.authoring.fields.learningPoints} htmlFor="case-learning" hint={t.cases.authoring.fields.learningPointsHint}>
              <Textarea id="case-learning" value={learningPoints} onChange={(event) => setLearningPoints(event.target.value)} rows={4} dir="auto" />
            </Field>
            <div className="flex flex-col gap-3">
              <p className="text-[13px] font-medium text-charcoal">{t.cases.authoring.fields.references}</p>
              {references.map((ref, index) => (
                <div key={index} className="grid gap-2 rounded-xl border border-hairline bg-soft/40 p-3 sm:grid-cols-[1fr_2fr_2fr_auto]">
                  <Input aria-label={t.cases.authoring.fields.refLabel} placeholder={t.cases.authoring.fields.refLabel} value={ref.label} onChange={(event) => setReferences((list) => list.map((item, i) => (i === index ? { ...item, label: event.target.value } : item)))} className="h-9 text-[12px]" dir="auto" />
                  <Input aria-label={t.cases.authoring.fields.refCitation} placeholder={t.cases.authoring.fields.refCitation} value={ref.citation} onChange={(event) => setReferences((list) => list.map((item, i) => (i === index ? { ...item, citation: event.target.value } : item)))} className="h-9 text-[12px]" dir="auto" />
                  <Input aria-label={t.cases.authoring.fields.refUrl} placeholder="https://" value={ref.url} onChange={(event) => setReferences((list) => list.map((item, i) => (i === index ? { ...item, url: event.target.value } : item)))} className="h-9 text-[12px]" />
                  <button type="button" onClick={() => setReferences((list) => list.filter((_, i) => i !== index))} className="rounded-full border border-hairline px-2.5 py-1 text-[11.5px] text-charcoal hover:border-charcoal/40" aria-label={t.cases.authoring.fields.removeReference}>×</button>
                </div>
              ))}
              <div>
                <Button type="button" size="sm" variant="secondary" onClick={() => setReferences((list) => [...list, { label: "", citation: "", url: "" }])}>{t.cases.authoring.fields.addReference}</Button>
              </div>
            </div>
          </>
        )}

        {STEP_KEYS[step] === "consent" && (
          <>
            <p className="text-[13px] font-medium text-charcoal">{t.cases.review.privacyDeclaration}</p>
            <label className="flex items-start gap-3 rounded-xl border border-hairline bg-soft/40 p-4 text-[13px] leading-6 text-charcoal">
              <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1 h-4 w-4 accent-[#8b6cf0]" />
              <span>{t.cases.authoring.fields.consent}</span>
            </label>
            <p className="text-[12px] text-muted">{t.cases.authoring.fields.consentHint}</p>
          </>
        )}

        {STEP_KEYS[step] === "preview" && (
          <>
            <p className="text-[13px] text-charcoal/70">{t.cases.authoring.preview.notice}</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-hairline bg-soft/40 p-4">
                <p className="eyebrow">{t.cases.authoring.total}</p>
                <p className="mt-1 text-[13px] text-ink">{titles.ku || titles.ar || titles.en || "—"}</p>
              </div>
              <div className="rounded-xl border border-hairline bg-soft/40 p-4">
                <p className="eyebrow">{t.cases.authoring.images.title}</p>
                <p className="mt-1 text-[13px] text-ink ltr-numeric">{images.length}</p>
              </div>
              <div className="rounded-xl border border-hairline bg-soft/40 p-4">
                <p className="eyebrow">{t.cases.review.privacyDeclaration}</p>
                <p className="mt-1 text-[13px] text-ink">{consent ? t.cases.review.privacyConfirmed : t.cases.review.privacyMissing}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => void saveDraft()} disabled={saving}>
                {saving ? <Spinner /> : null}
                {saving ? t.cases.authoring.saving : t.cases.authoring.saveDraft}
              </Button>
              {caseId !== null && (
                <Button type="button" variant="secondary" size="sm" onClick={async () => { const saved = await saveDraft(false); if (saved) router.push(`/dashboard/cases/${caseId}/preview`); }}>
                  {t.cases.authoring.previewAction}
                </Button>
              )}
            </div>
          </>
        )}
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" variant="secondary" size="sm" onClick={() => { setStep((s) => Math.max(0, s - 1)); window.scrollTo({ top: 0, behavior: "smooth" }); }} disabled={step === 0}>
          {t.cases.authoring.previous}
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => void saveDraft()} disabled={saving || submitting}>
            {saving ? <Spinner /> : null}
            {saving ? t.cases.authoring.saving : t.cases.authoring.saveDraft}
          </Button>
          {step < STEP_KEYS.length - 1 ? (
            <Button type="button" size="sm" onClick={() => void nextStep()} disabled={saving}>
              {t.cases.authoring.next}
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={() => void handleSubmit()} disabled={submitting || saving || !canSubmitNow}>
              {submitting ? <Spinner /> : null}
              {t.cases.authoring.submit}
            </Button>
          )}
        </div>
      </div>

      {step >= 0 && !canSubmitNow && caseId !== null && (
        <p className="text-[12px] text-muted">
          {t.cases.authoring.preview.cannotSubmit}{" "}
          <Link href={`/dashboard/cases/${caseId}/preview`} className="font-medium text-ink underline underline-offset-4">{t.cases.authoring.previewAction}</Link>
        </p>
      )}

      <ConfirmDialog
        open={imageDelete !== null}
        title={t.cases.authoring.images.removeConfirm}
        confirmLabel={t.cases.authoring.images.remove}
        cancelLabel={t.common.cancel}
        onConfirm={() => void confirmDeleteImage()}
        onCancel={() => setImageDelete(null)}
      />
    </div>
  );
}
