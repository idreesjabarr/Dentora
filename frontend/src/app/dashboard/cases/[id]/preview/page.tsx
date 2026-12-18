"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { caseAuthoringApi, ApiError } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import { CaseBody } from "@/components/cases/CaseBody";
import { CaseDifficultyBadge, CaseStatusBadge } from "@/components/cases/CaseCard";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import type { ClinicalCaseDetail } from "@/lib/types";

export default function CasePreviewPage() {
  const { t } = useI18n();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = Number(params.id);
  const [caseItem, setCaseItem] = useState<ClinicalCaseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const detail = await caseAuthoringApi.get(id);
      setCaseItem(detail);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [id, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      await caseAuthoringApi.submit(id);
      router.push("/dashboard/cases");
    } catch (err) {
      if (err instanceof ApiError && err.code === "VALIDATION_ERROR") {
        setError(Object.values(err.errors).flat().join(" "));
      } else {
        setError(describeApiError(err, t));
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <div className="flex justify-center py-20 text-charcoal" role="status"><Spinner /></div>;
  }

  if (error && !caseItem) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="error">{error}</Alert>
        <Button href="/dashboard/cases" size="sm" variant="secondary">{t.common.back}</Button>
      </div>
    );
  }

  if (!caseItem) return null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="eyebrow">{t.cases.authoring.preview.title}</p>
          <h2 className="mt-1.5 text-2xl font-medium tracking-tight text-ink">{caseItem.title || "—"}</h2>
          <p className="mt-1 text-[12.5px] text-charcoal/65">{t.cases.authoring.preview.notice}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button href={`/dashboard/cases/${caseItem.id}/edit`} size="sm" variant="secondary">{t.cases.authoring.preview.backToEdit}</Button>
          {caseItem.permissions.canSubmit && (
            <Button type="button" size="sm" onClick={() => void submit()} disabled={submitting}>
              {submitting ? <Spinner /> : null}
              {t.cases.authoring.preview.submit}
            </Button>
          )}
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}
      {!caseItem.permissions.canSubmit && caseItem.permissions.canEdit && (
        <Alert tone="neutral">{t.cases.authoring.preview.cannotSubmit}</Alert>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <CaseStatusBadge status={caseItem.status} />
        {caseItem.specialty && <Badge tone="dark">{caseItem.specialty.name}</Badge>}
        {caseItem.category && <Badge>{caseItem.category.name}</Badge>}
        <CaseDifficultyBadge difficulty={caseItem.difficulty} />
      </div>

      <article className="rounded-2xl border border-hairline bg-paper p-5 sm:p-8">
        <CaseBody caseItem={caseItem} />
      </article>

      <Link href="/dashboard/cases" className="text-[13px] font-medium text-ink underline-offset-4 hover:underline">← {t.common.back}</Link>
    </div>
  );
}
