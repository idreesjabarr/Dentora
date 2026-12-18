"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { casesApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import { CaseCard } from "@/components/cases/CaseCard";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, inputClasses } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";
import type { CaseCategory, CaseSpecialty, CaseTag, ClinicalCase, PaginationMeta } from "@/lib/types";

export default function CaseBrowsePage() {
  const { t } = useI18n();
  const [specialties, setSpecialties] = useState<CaseSpecialty[]>([]);
  const [categories, setCategories] = useState<CaseCategory[]>([]);
  const [tags, setTags] = useState<CaseTag[]>([]);
  const [cases, setCases] = useState<ClinicalCase[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [initialised, setInitialised] = useState(false);

  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [category, setCategory] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [language, setLanguage] = useState("");
  const [tag, setTag] = useState("");
  const [author, setAuthor] = useState("");
  const [appliedAuthor, setAppliedAuthor] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState("latest");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const initial = {
      q: params.get("q") ?? "",
      specialty: params.get("specialty") ?? "",
      category: params.get("category") ?? "",
      sort: params.get("sort") ?? "latest",
    };
    Promise.all([casesApi.specialties(), casesApi.categories(), casesApi.tags()])
      .then(([s, c, tg]) => {
        if (cancelled) return;
        setSpecialties(s.filter((item) => item.isActive !== false));
        setCategories(c.filter((item) => item.isActive !== false));
        setTags(tg);
      })
      .catch(() => undefined);
    Promise.resolve().then(() => {
      if (cancelled) return;
      setQ(initial.q);
      setAppliedQ(initial.q);
      setSpecialty(initial.specialty);
      setCategory(initial.category);
      setSort(initial.sort);
      setInitialised(true);
    });
    return () => { cancelled = true; };
  }, []);

  const load = useCallback(async () => {
    if (!initialised) return;
    setLoading(true);
    setError(null);
    try {
      const result = await casesApi.list({
        q: appliedQ || undefined,
        specialty: specialty || undefined,
        category: category || undefined,
        difficulty: difficulty || undefined,
        language: language || undefined,
        tag: tag || undefined,
        author: appliedAuthor || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        sort,
        page,
        per_page: 9,
      });
      setCases(result.cases);
      setMeta(result.meta);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [initialised, appliedQ, specialty, category, difficulty, language, tag, appliedAuthor, dateFrom, dateTo, sort, page, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  function submit(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setAppliedQ(q.trim());
    setAppliedAuthor(author.trim());
  }

  function clearFilters() {
    setQ("");
    setAppliedQ("");
    setAuthor("");
    setAppliedAuthor("");
    setSpecialty("");
    setCategory("");
    setDifficulty("");
    setLanguage("");
    setTag("");
    setDateFrom("");
    setDateTo("");
    setSort("latest");
    setPage(1);
  }

  return (
    <div className="min-h-dvh bg-paper">
      <PublicHeader />
      <main id="main-content" className="mx-auto w-full max-w-[70rem] px-4 py-8 sm:px-6 lg:px-10">
        <p className="eyebrow">{t.cases.library.eyebrow}</p>
        <h1 className="mt-2 text-2xl font-medium tracking-tight text-ink sm:text-[2rem]">{t.cases.browse.title}</h1>
        <p className="mt-2 max-w-2xl text-[13.5px] leading-6 text-charcoal/70">{t.cases.browse.subtitle}</p>

        <form onSubmit={submit} className="mt-6 flex flex-col gap-3 rounded-2xl border border-hairline bg-paper p-4 sm:p-5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <label htmlFor="browse-q" className="sr-only">{t.cases.library.searchPlaceholder}</label>
            <input
              id="browse-q"
              type="search"
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder={t.cases.library.searchPlaceholder}
              className={cn(inputClasses, "sm:flex-1")}
            />
            <Button type="submit" size="sm" className="sm:shrink-0">{t.cases.browse.apply}</Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <Field label={t.cases.browse.specialty} htmlFor="filter-specialty">
              <Select id="filter-specialty" value={specialty} onChange={(event) => { setSpecialty(event.target.value); setPage(1); }}>
                <option value="">{t.cases.browse.allSpecialties}</option>
                {specialties.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
              </Select>
            </Field>
            <Field label={t.cases.browse.category} htmlFor="filter-category">
              <Select id="filter-category" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
                <option value="">{t.cases.browse.allCategories}</option>
                {categories.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
              </Select>
            </Field>
            <Field label={t.cases.browse.difficulty} htmlFor="filter-difficulty">
              <Select id="filter-difficulty" value={difficulty} onChange={(event) => { setDifficulty(event.target.value); setPage(1); }}>
                <option value="">{t.cases.browse.allDifficulties}</option>
                {(["beginner", "intermediate", "advanced"] as const).map((value) => <option key={value} value={value}>{t.cases.difficulty[value]}</option>)}
              </Select>
            </Field>
            <Field label={t.cases.browse.language} htmlFor="filter-language">
              <Select id="filter-language" value={language} onChange={(event) => { setLanguage(event.target.value); setPage(1); }}>
                <option value="">{t.cases.browse.allLanguages}</option>
                <option value="ku">{t.languages.ku}</option>
                <option value="ar">{t.languages.ar}</option>
                <option value="en">{t.languages.en}</option>
              </Select>
            </Field>
            <Field label={t.cases.browse.tag} htmlFor="filter-tag">
              <Select id="filter-tag" value={tag} onChange={(event) => { setTag(event.target.value); setPage(1); }}>
                <option value="">{t.cases.browse.allTags}</option>
                {tags.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
              </Select>
            </Field>
            <Field label={t.cases.browse.author} htmlFor="filter-author">
              <Input id="filter-author" value={author} onChange={(event) => setAuthor(event.target.value)} placeholder={t.cases.browse.authorPlaceholder} onBlur={() => { setAppliedAuthor(author.trim()); setPage(1); }} />
            </Field>
            <Field label={t.cases.browse.fromDate} htmlFor="filter-from">
              <Input id="filter-from" type="date" value={dateFrom} onChange={(event) => { setDateFrom(event.target.value); setPage(1); }} />
            </Field>
            <Field label={t.cases.browse.toDate} htmlFor="filter-to">
              <Input id="filter-to" type="date" value={dateTo} onChange={(event) => { setDateTo(event.target.value); setPage(1); }} />
            </Field>
            <Field label={t.cases.browse.sort} htmlFor="filter-sort">
              <Select id="filter-sort" value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}>
                <option value="latest">{t.cases.browse.sortLatest}</option>
                <option value="popular">{t.cases.browse.sortPopular}</option>
                <option value="oldest">{t.cases.browse.sortOldest}</option>
                <option value="discussed">{t.cases.browse.sortDiscussed}</option>
              </Select>
            </Field>
            <div className="flex items-end">
              <Button type="button" size="sm" variant="secondary" onClick={clearFilters} className="w-full">{t.cases.browse.clearFilters}</Button>
            </div>
          </div>
        </form>

        {error && (
          <div className="mt-5 flex flex-col gap-3">
            <Alert tone="error">{error}</Alert>
            <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
        ) : cases.length === 0 ? (
          <div className="mt-6"><EmptyState title={t.cases.browse.empty} body={t.cases.browse.emptyBody} action={<Button type="button" size="sm" variant="secondary" onClick={clearFilters}>{t.cases.browse.clearFilters}</Button>} /></div>
        ) : (
          <>
            <p className="mt-5 text-[12.5px] text-muted ltr-numeric">{meta?.total ?? cases.length} {t.cases.browse.results}</p>
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {cases.map((item) => <CaseCard key={item.id} caseItem={item} />)}
            </div>
            {meta && (
              <div className="mt-6">
                <Pagination
                  currentPage={meta.current_page}
                  lastPage={meta.last_page}
                  labels={{ previous: t.common.previous, next: t.common.next, page: t.common.page, of: t.common.of }}
                  onPage={setPage}
                  disabled={loading}
                />
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
