"use client";

import { useEffect, useState } from "react";
import { casesApi } from "@/lib/api";
import { useI18n } from "@/components/providers/I18nProvider";
import { CaseWizard } from "@/components/cases/CaseWizard";
import { Alert } from "@/components/ui/Alert";
import { Spinner } from "@/components/ui/Spinner";
import type { CaseCategory, CaseSpecialty, CaseTag } from "@/lib/types";

export default function NewCasePage() {
  const { t } = useI18n();
  const [specialties, setSpecialties] = useState<CaseSpecialty[]>([]);
  const [categories, setCategories] = useState<CaseCategory[]>([]);
  const [tags, setTags] = useState<CaseTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([casesApi.specialties(), casesApi.categories(), casesApi.tags()])
      .then(([s, c, tg]) => {
        if (cancelled) return;
        setSpecialties(s);
        setCategories(c);
        setTags(tg);
      })
      .catch(() => { if (!cancelled) setError(t.common.error); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) {
    return <div className="flex justify-center py-20 text-charcoal" role="status"><Spinner /></div>;
  }

  if (error) {
    return <Alert tone="error">{error}</Alert>;
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[12.5px] text-charcoal/65">{t.cases.authoring.subtitle}</p>
      <CaseWizard caseId={null} initial={null} specialties={specialties} categories={categories} tags={tags} />
    </div>
  );
}
