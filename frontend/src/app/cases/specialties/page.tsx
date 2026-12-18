"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { casesApi } from "@/lib/api";
import { useI18n } from "@/components/providers/I18nProvider";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import type { CaseSpecialty } from "@/lib/types";

export default function CaseSpecialtiesPage() {
  const { t, locale } = useI18n();
  const [specialties, setSpecialties] = useState<CaseSpecialty[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    casesApi.specialties()
      .then((items) => { if (!cancelled) setSpecialties(items.filter((item) => item.isActive !== false)); })
      .catch(() => { if (!cancelled) setError(t.common.error); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-dvh bg-paper">
      <PublicHeader />
      <main id="main-content" className="mx-auto w-full max-w-[70rem] px-4 py-8 sm:px-6 lg:py-12 lg:px-10">
        <p className="eyebrow">{t.cases.library.eyebrow}</p>
        <h1 className="mt-2 text-2xl font-medium tracking-tight text-ink sm:text-[2rem]">{t.cases.library.specialtiesTitle}</h1>
        <p className="mt-2 max-w-2xl text-[13.5px] leading-6 text-charcoal/70">{t.cases.library.specialtiesSubtitle}</p>

        {error && <div className="mt-6"><Alert tone="error">{error}</Alert></div>}

        {loading ? (
          <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {specialties.map((item) => {
              const description = item.descriptions ? item.descriptions[locale] ?? item.descriptions.en : null;
              return (
                <article key={item.id} className="flex flex-col rounded-2xl border border-hairline bg-paper p-5 transition-colors hover:border-charcoal/30">
                  <h2 className="text-[16px] font-medium tracking-tight text-ink">{item.labels?.[locale] || item.name}</h2>
                  {description && <p className="mt-2 text-[13px] leading-6 text-charcoal/70" dir="auto">{description}</p>}
                  <p className="mt-3 text-[11.5px] text-muted ltr-numeric">{item.casesCount ?? 0} {t.cases.library.casesCount}</p>
                  <div className="mt-4">
                    <Button href={`/cases/browse?specialty=${item.slug}`} size="sm" variant="secondary">{t.cases.library.openCase}</Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div className="mt-10">
          <Link href="/cases" className="text-[13px] font-medium text-ink underline-offset-4 hover:underline">← {t.cases.detail.back}</Link>
        </div>
      </main>
    </div>
  );
}
