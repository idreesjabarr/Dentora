"use client";

import { useI18n } from "@/components/providers/I18nProvider";
import type { ClinicalCaseDetail } from "@/lib/types";
import { CaseGallery } from "./CaseGallery";
import { CaseSection, RichText } from "./RichText";

function hasText(value: string | null | undefined): boolean {
  return Boolean(value && value.replace(/<[^>]*>/g, "").trim() !== "" || (value && value.includes("<img")));
}

export function CaseBody({ caseItem, showPrivacyNotice = true }: { caseItem: ClinicalCaseDetail; showPrivacyNotice?: boolean }) {
  const { t } = useI18n();
  const examinationEntries = Object.entries(caseItem.examination ?? {}).filter(([, value]) => hasText(value));
  const planningEntries = Object.entries(caseItem.treatmentPlanning ?? {}).filter(([, value]) => hasText(value));
  const outcomeEntries = Object.entries(caseItem.outcome ?? {}).filter(([, value]) => hasText(value));
  const diagnostics = caseItem.diagnostics ?? { clinical_findings: "", radiographic_findings: "", observations: "", final_diagnosis: "", differential: [] };
  const diagnosticFields = ([
    ["clinical_findings", diagnostics.clinical_findings],
    ["radiographic_findings", diagnostics.radiographic_findings],
    ["observations", diagnostics.observations],
  ] as const).filter(([, value]) => hasText(value));
  const hasDifferential = (diagnostics.differential ?? []).length > 0;
  const hasFinal = hasText(diagnostics.final_diagnosis);
  const hasDiagnostics = diagnosticFields.length > 0 || hasDifferential || hasFinal;

  const images = caseItem.images ?? [];
  const steps = caseItem.steps ?? [];
  const looseImages = images.filter((img) => !img.stepId);
  const hasProcedure = steps.length > 0 || images.some((img) => img.stepId);

  return (
    <div className="flex flex-col gap-7">
      {hasText(caseItem.overview) && (
        <CaseSection title={t.cases.detail.overview}>
          <RichText html={caseItem.overview} />
        </CaseSection>
      )}

      {hasText(caseItem.chiefComplaint) && (
        <CaseSection title={t.cases.detail.chiefComplaint}>
          <RichText html={caseItem.chiefComplaint} />
        </CaseSection>
      )}

      {hasText(caseItem.history) && (
        <CaseSection title={t.cases.detail.history}>
          <RichText html={caseItem.history} />
        </CaseSection>
      )}

      {examinationEntries.length > 0 && (
        <CaseSection title={t.cases.detail.examination}>
          <div className="grid gap-5 sm:grid-cols-2">
            {examinationEntries.map(([key, value]) => (
              <div key={key} className="rounded-xl border border-hairline bg-soft/40 p-4">
                <h3 className="text-[12.5px] font-medium text-ink">
                  {t.cases.detail.examinationFields[key as keyof typeof t.cases.detail.examinationFields] ?? key}
                </h3>
                <RichText html={value} className="mt-2" />
              </div>
            ))}
          </div>
        </CaseSection>
      )}

      {hasDiagnostics && (
        <CaseSection title={t.cases.detail.diagnostics}>
          <div className="flex flex-col gap-4">
            {diagnosticFields.length > 0 && (
              <div className="grid gap-5 sm:grid-cols-2">
                {diagnosticFields.map(([key, value]) => (
                  <div key={key}>
                    <h3 className="text-[12.5px] font-medium text-ink">
                      {t.cases.detail.diagnosticsFields[key as keyof typeof t.cases.detail.diagnosticsFields] ?? key}
                    </h3>
                    <RichText html={value} className="mt-1" />
                  </div>
                ))}
              </div>
            )}
            {hasDifferential && (
              <div>
                <h3 className="text-[12.5px] font-medium text-ink">{t.cases.detail.diagnosticsFields.differential}</h3>
                <ul className="mt-2 list-disc ps-5 text-[13.5px] leading-7 text-charcoal/85" dir="auto">
                  {diagnostics.differential.map((item, index) => <li key={index}>{item}</li>)}
                </ul>
              </div>
            )}
            {hasFinal && (
              <div className="rounded-xl border border-hairline bg-mist/60 p-4">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{t.cases.detail.diagnosticsFields.final_diagnosis}</h3>
                <RichText html={diagnostics.final_diagnosis} className="mt-1.5 text-[14.5px] font-medium text-ink" />
              </div>
            )}
          </div>
        </CaseSection>
      )}

      {planningEntries.length > 0 && (
        <CaseSection title={t.cases.detail.treatmentPlanning}>
          <div className="grid gap-5 sm:grid-cols-2">
            {planningEntries.map(([key, value]) => (
              <div key={key}>
                <h3 className="text-[12.5px] font-medium text-ink">
                  {t.cases.detail.treatmentFields[key as keyof typeof t.cases.detail.treatmentFields] ?? key}
                </h3>
                <RichText html={value} className="mt-1" />
              </div>
            ))}
          </div>
        </CaseSection>
      )}

      {hasProcedure && (
        <CaseSection title={t.cases.detail.procedure}>
          <ol className="flex flex-col gap-5">
            {steps.map((step, index) => {
              const stepImages = images.filter((img) => img.stepId === step.id);
              return (
                <li key={step.id} className="rounded-xl border border-hairline bg-paper p-4 sm:p-5">
                  <div className="flex items-baseline gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-[11px] font-medium text-paper ltr-numeric">{index + 1}</span>
                    <h3 className="text-[14.5px] font-medium text-ink" dir="auto">{step.title}</h3>
                  </div>
                  {hasText(step.description) && <RichText html={step.description} className="mt-2 ps-9" />}
                  {stepImages.length > 0 && (
                    <div className="mt-3 ps-0 sm:ps-9">
                      <CaseGallery images={stepImages} steps={steps} />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          {looseImages.length > 0 && (
            <div className="mt-6">
              <CaseGallery images={looseImages} steps={steps} />
            </div>
          )}
        </CaseSection>
      )}

      {!hasProcedure && looseImages.length > 0 && (
        <CaseSection title={t.cases.detail.gallery}>
          <CaseGallery images={looseImages} steps={steps} />
        </CaseSection>
      )}

      {outcomeEntries.length > 0 && (
        <CaseSection title={t.cases.detail.outcome}>
          <div className="grid gap-5 sm:grid-cols-2">
            {outcomeEntries.map(([key, value]) => (
              <div key={key}>
                <h3 className="text-[12.5px] font-medium text-ink">
                  {t.cases.detail.outcomeFields[key as keyof typeof t.cases.detail.outcomeFields] ?? key}
                </h3>
                <RichText html={value} className="mt-1" />
              </div>
            ))}
          </div>
        </CaseSection>
      )}

      {hasText(caseItem.discussion) && (
        <CaseSection title={t.cases.detail.discussion}>
          <RichText html={caseItem.discussion} />
        </CaseSection>
      )}

      {(caseItem.references ?? []).length > 0 && (
        <CaseSection title={t.cases.detail.references}>
          <ol className="flex flex-col gap-2.5">
            {caseItem.references.map((ref, index) => (
              <li key={index} className="text-[13px] leading-6 text-charcoal/80" dir="auto">
                {ref.label && <span className="font-medium text-ink">{ref.label}. </span>}
                {ref.citation}
                {ref.url && (
                  <>
                    {" "}
                    <a href={ref.url} target="_blank" rel="noopener noreferrer nofollow" className="text-ink underline underline-offset-4">
                      {ref.url}
                    </a>
                  </>
                )}
              </li>
            ))}
          </ol>
        </CaseSection>
      )}

      {(caseItem.learningPoints ?? []).length > 0 && (
        <section aria-label={t.cases.detail.learningPoints} className="rounded-2xl border border-ink bg-soft p-5 sm:p-6">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-charcoal">{t.cases.detail.learningPoints}</h2>
          <ul className="mt-4 flex flex-col gap-3">
            {caseItem.learningPoints.map((point, index) => (
              <li key={index} className="flex gap-3 text-[14px] leading-7 text-ink" dir="auto">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
        </section>
      )}

      {showPrivacyNotice && (
        <p className="border-t border-hairline pt-5 text-[11.5px] text-muted">{t.cases.detail.privacyNotice}</p>
      )}
    </div>
  );
}
