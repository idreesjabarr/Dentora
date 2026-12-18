"use client";

import { useCallback, useEffect, useState } from "react";
import { caseAuthoringApi, casesApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import { CaseCard } from "@/components/cases/CaseCard";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { inputClasses } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";
import type { CaseSpecialty, ClinicalCase, PaginationMeta } from "@/lib/types";

export default function SavedCasesPage() {
  const { t } = useI18n();
  const [specialties, setSpecialties] = useState<CaseSpecialty[]>([]);
  const [cases, setCases] = useState<ClinicalCase[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [specialty, setSpecialty] = useState("");
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    casesApi.specialties().then(setSpecialties).catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await caseAuthoringApi.bookmarks({ specialty: specialty || undefined, q: appliedQ || undefined, page, per_page: 9 });
      setCases(result.cases);
      setMeta(result.meta);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [specialty, appliedQ, page, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">{t.cases.saved.subtitle}</p>
        <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink sm:text-[2rem]">{t.cases.saved.title}</h2>
      </div>

      <form onSubmit={(event) => { event.preventDefault(); setPage(1); setAppliedQ(q.trim()); }} className="flex flex-col gap-3 rounded-2xl border border-hairline bg-paper p-4 sm:flex-row sm:items-center sm:p-5">
        <label htmlFor="saved-search" className="sr-only">{t.cases.saved.searchPlaceholder}</label>
        <input id="saved-search" type="search" value={q} onChange={(event) => setQ(event.target.value)} placeholder={t.cases.saved.searchPlaceholder} className={cn(inputClasses, "sm:flex-1")} />
        <Select aria-label={t.cases.browse.specialty} value={specialty} onChange={(event) => { setSpecialty(event.target.value); setPage(1); }} className="sm:w-52">
          <option value="">{t.cases.browse.allSpecialties}</option>
          {specialties.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
        </Select>
        <Button type="submit" size="sm">{t.common.search}</Button>
      </form>

      {error && (
        <div className="flex flex-col gap-3">
          <Alert tone="error">{error}</Alert>
          <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
      ) : cases.length === 0 ? (
        <EmptyState title={t.cases.saved.empty} body={t.cases.saved.emptyBody} action={<Button href="/cases" size="sm">{t.cases.saved.browse}</Button>} />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {cases.map((item) => <CaseCard key={item.id} caseItem={item} />)}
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
    </div>
  );
}
