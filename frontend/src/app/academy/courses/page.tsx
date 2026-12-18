"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { academyApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import type { Category, Course, PaginationMeta } from "@/lib/types";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { CourseCard } from "@/components/academy/CourseCard";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { inputClasses } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

export default function AcademyCatalogPage() {
  const { t } = useI18n();
  const [categories, setCategories] = useState<Category[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("latest");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const initialCategory = new URLSearchParams(window.location.search).get("category");
    academyApi.categories().then((cats) => { if (!cancelled) setCategories(cats); }).catch(() => undefined);
    Promise.resolve(initialCategory).then((value) => {
      if (!cancelled && value) setCategory(value);
    });
    return () => { cancelled = true; };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await academyApi.courses({ q: appliedQ || undefined, category: category || undefined, sort, page, per_page: 9 });
      setCourses(result.courses);
      setMeta(result.meta);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [appliedQ, category, sort, page, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setAppliedQ(q.trim());
  }

  return (
    <div className="min-h-dvh bg-paper">
      <PublicHeader />
      <main id="main-content" className="mx-auto w-full max-w-[70rem] px-4 py-8 sm:px-6 lg:px-10">
        <p className="eyebrow">{t.academy.catalog.subtitle}</p>
        <h1 className="mt-2 text-2xl font-medium tracking-tight text-ink sm:text-[2rem]">{t.academy.catalog.title}</h1>

        <form onSubmit={submit} className="mt-6 flex flex-col gap-3 rounded-2xl border border-hairline bg-paper p-4 sm:flex-row sm:items-center sm:p-5">
          <input
            type="search"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder={t.academy.catalog.searchPlaceholder}
            aria-label={t.academy.catalog.searchPlaceholder}
            className={cn(inputClasses, "sm:flex-1")}
          />
          <Select aria-label={t.common.category} value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} className="sm:w-52">
            <option value="">{t.common.allCategories}</option>
            {categories.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
          </Select>
          <Select aria-label={t.common.status} value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }} className="sm:w-40">
            <option value="latest">{t.academy.catalog.sortLatest}</option>
            <option value="title">{t.academy.catalog.sortTitle}</option>
          </Select>
          <Button type="submit" size="sm" className="sm:shrink-0">{t.common.search}</Button>
        </form>

        {error && (
          <div className="mt-5 flex flex-col gap-3">
            <Alert tone="error">{error}</Alert>
            <div><Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t.common.retry}</Button></div>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
        ) : courses.length === 0 ? (
          <div className="mt-6"><EmptyState title={t.academy.catalog.empty} body={t.academy.catalog.emptyBody} /></div>
        ) : (
          <>
            <p className="mt-5 text-[12.5px] text-muted ltr-numeric">{meta?.total ?? courses.length} {t.academy.catalog.results}</p>
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {courses.map((course) => <CourseCard key={course.id} course={course} />)}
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
