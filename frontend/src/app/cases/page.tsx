"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { casesApi } from "@/lib/api";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { CaseCard } from "@/components/cases/CaseCard";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { inputClasses } from "@/components/ui/Field";
import { cn } from "@/lib/cn";
import type { CaseCategory, CaseSpecialty, ClinicalCase } from "@/lib/types";

function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-hairline bg-paper" aria-hidden="true">
      <div className="aspect-[16/10] animate-pulse bg-mist" />
      <div className="flex flex-col gap-2 p-5">
        <div className="h-3 w-24 animate-pulse rounded bg-mist" />
        <div className="h-4 w-3/4 animate-pulse rounded bg-mist" />
        <div className="h-3 w-full animate-pulse rounded bg-mist" />
      </div>
    </div>
  );
}

export default function CaseLibraryLandingPage() {
  const { t } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [featured, setFeatured] = useState<ClinicalCase[]>([]);
  const [recent, setRecent] = useState<ClinicalCase[]>([]);
  const [popular, setPopular] = useState<ClinicalCase[]>([]);
  const [specialties, setSpecialties] = useState<CaseSpecialty[]>([]);
  const [categories, setCategories] = useState<CaseCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([casesApi.featured(6), casesApi.recent(6), casesApi.popular(6), casesApi.specialties(), casesApi.categories()])
      .then(([f, r, p, s, c]) => {
        if (cancelled) return;
        setFeatured(f);
        setRecent(r);
        setPopular(p);
        setSpecialties(s.filter((item) => item.isActive !== false));
        setCategories(c.filter((item) => item.isActive !== false));
      })
      .catch(() => { if (!cancelled) setError(t.common.error); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function search(event: FormEvent) {
    event.preventDefault();
    const term = q.trim();
    router.push(term ? `/cases/browse?q=${encodeURIComponent(term)}` : "/cases/browse");
  }

  return (
    <div className="min-h-dvh bg-paper">
      <PublicHeader />
      <main id="main-content">
        <section className="border-b border-hairline bg-soft/40">
          <div className="mx-auto w-full max-w-[70rem] px-4 py-12 sm:px-6 sm:py-16 lg:px-10">
            <p className="eyebrow">{t.cases.library.eyebrow}</p>
            <h1 className="mt-3 max-w-3xl text-balance text-[2rem] font-medium leading-tight tracking-tight text-ink sm:text-[2.75rem]">
              {t.cases.library.title}
            </h1>
            <p className="mt-4 max-w-2xl text-[15px] leading-7 text-charcoal/70">{t.cases.library.subtitle}</p>
            <form onSubmit={search} className="mt-8 flex flex-col gap-2 sm:flex-row sm:items-center" role="search">
              <label htmlFor="case-hero-search" className="sr-only">{t.cases.library.searchPlaceholder}</label>
              <input
                id="case-hero-search"
                type="search"
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder={t.cases.library.searchPlaceholder}
                className={cn(inputClasses, "h-12 bg-paper sm:flex-1")}
              />
              <Button type="submit" size="lg" className="sm:shrink-0">{t.cases.library.search}</Button>
            </form>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button href="/cases/browse" size="sm" variant="secondary">{t.cases.library.browseAll}</Button>
              <Link href="/cases/specialties" className="text-[13px] font-medium text-charcoal/80 underline-offset-4 hover:text-ink hover:underline">
                {t.cases.library.browseSpecialties}
              </Link>
              <Link
                href={user ? "/dashboard/cases/new" : "/sign-in"}
                className="ms-auto text-[13px] font-medium text-charcoal/80 underline-offset-4 hover:text-ink hover:underline"
              >
                {t.cases.library.startCase}
              </Link>
            </div>
          </div>
        </section>

        <div className="mx-auto flex w-full max-w-[70rem] flex-col gap-12 px-4 py-10 sm:px-6 sm:py-14 lg:px-10">
          {error && <Alert tone="error">{error}</Alert>}

          <section aria-labelledby="featured-heading">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="featured-heading" className="text-[20px] font-medium tracking-tight text-ink">{t.cases.library.featured}</h2>
            </div>
            {loading ? (
              <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <CardSkeleton key={i} />)}</div>
            ) : featured.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-hairline px-4 py-6 text-[13px] text-charcoal/60">{t.cases.library.featuredEmpty}</p>
            ) : (
              <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {featured.map((item) => <CaseCard key={item.id} caseItem={item} />)}
              </div>
            )}
          </section>

          <section aria-labelledby="specialties-heading">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <h2 id="specialties-heading" className="text-[20px] font-medium tracking-tight text-ink">{t.cases.library.specialtiesTitle}</h2>
                <p className="mt-1 text-[13px] text-charcoal/65">{t.cases.library.specialtiesSubtitle}</p>
              </div>
              <Link href="/cases/specialties" className="shrink-0 text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.cases.library.viewAll}</Link>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {(loading ? Array.from({ length: 8 }, (_, i) => ({ id: i, slug: "", name: "", casesCount: 0 } as CaseSpecialty)) : specialties.slice(0, 12)).map((item) => (
                <Link
                  key={`${item.slug}-${item.id}`}
                  href={item.slug ? `/cases/browse?specialty=${item.slug}` : "/cases/specialties"}
                  className="group rounded-xl border border-hairline bg-paper p-4 transition-colors hover:border-charcoal/30"
                >
                  <p className="text-[13.5px] font-medium leading-snug text-ink">{item.name || (loading ? "…" : "")}</p>
                  <p className="mt-1.5 text-[11.5px] text-muted ltr-numeric">{loading ? "—" : `${item.casesCount ?? 0} ${t.cases.library.casesCount}`}</p>
                </Link>
              ))}
            </div>
            {categories.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t.cases.library.categories}</span>
                {categories.map((cat) => (
                  <Link key={cat.id} href={`/cases/browse?category=${cat.slug}`} className="rounded-full border border-hairline px-3 py-1 text-[11.5px] text-charcoal/75 hover:border-charcoal/40 hover:text-ink">
                    {cat.name}
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="recent-heading">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="recent-heading" className="text-[20px] font-medium tracking-tight text-ink">{t.cases.library.recent}</h2>
              <Link href="/cases/browse?sort=latest" className="text-[12.5px] font-medium text-ink underline-offset-4 hover:underline">{t.cases.library.viewAll}</Link>
            </div>
            {loading ? (
              <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <CardSkeleton key={i} />)}</div>
            ) : recent.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-hairline px-6 py-12 text-center">
                <p className="text-[15px] font-medium text-ink">{t.cases.library.noCases}</p>
                <p className="mt-1 text-[13px] text-charcoal/60">{t.cases.library.noCasesBody}</p>
              </div>
            ) : (
              <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {recent.map((item) => <CaseCard key={item.id} caseItem={item} />)}
              </div>
            )}
          </section>

          {popular.length > 0 && (
            <section aria-labelledby="popular-heading">
              <h2 id="popular-heading" className="text-[20px] font-medium tracking-tight text-ink">{t.cases.library.popular}</h2>
              <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {popular.map((item) => <CaseCard key={item.id} caseItem={item} />)}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
