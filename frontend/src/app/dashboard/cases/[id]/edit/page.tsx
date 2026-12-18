"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { caseAuthoringApi, casesApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import { CaseWizard } from "@/components/cases/CaseWizard";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import type { CaseCategory, CaseSpecialty, CaseTag, ClinicalCaseDetail } from "@/lib/types";

export default function EditCasePage() {
  const { t } = useI18n();
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const [specialties, setSpecialties] = useState<CaseSpecialty[]>([]);
  const [categories, setCategories] = useState<CaseCategory[]>([]);
  const [tags, setTags] = useState<CaseTag[]>([]);
  const [caseItem, setCaseItem] = useState<ClinicalCaseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [detail, s, c, tg] = await Promise.all([
        caseAuthoringApi.get(id),
        casesApi.specialties(),
        casesApi.categories(),
        casesApi.tags(),
      ]);
      setCaseItem(detail);
      setSpecialties(s);
      setCategories(c);
      setTags(tg);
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

  if (loading) {
    return <div className="flex justify-center py-20 text-charcoal" role="status"><Spinner /></div>;
  }

  if (error || !caseItem) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="error">{error ?? t.common.error}</Alert>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button>
          <Button href="/dashboard/cases" size="sm" variant="secondary">{t.common.back}</Button>
        </div>
      </div>
    );
  }

  return (
    <CaseWizard
      caseId={caseItem.id}
      initial={caseItem}
      specialties={specialties}
      categories={categories}
      tags={tags}
      onSaved={setCaseItem}
    />
  );
}
