"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { caseAdminApi, type SpecialtyPayload } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import { Textarea } from "@/components/ui/Textarea";
import type { CaseCategory, CaseSpecialty } from "@/lib/types";

const SECTION_KEYS = ["overview", "chief_complaint", "history", "examination", "diagnostics", "treatment_planning", "procedure", "outcome", "discussion", "references", "learning_points"] as const;

type Kind = "specialty" | "category";

const emptyForm = {
  name_en: "", name_ku: "", name_ar: "",
  description_en: "", description_ku: "", description_ar: "",
  slug: "", is_active: true, required_sections: [] as string[],
};

export default function AdminSpecialtiesPage() {
  const { t, locale } = useI18n();
  const [specialties, setSpecialties] = useState<CaseSpecialty[]>([]);
  const [categories, setCategories] = useState<CaseCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: Kind; id: number } | null>(null);
  const [formKind, setFormKind] = useState<Kind | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState({ ...emptyForm });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, c] = await Promise.all([caseAdminApi.specialties(), caseAdminApi.categories()]);
      setSpecialties(s);
      setCategories(c);
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  function openForm(kind: Kind, item?: CaseSpecialty | CaseCategory) {
    setFormKind(kind);
    setEditId(item?.id ?? null);
    setForm({
      name_en: item?.labels?.en ?? "",
      name_ku: item?.labels?.ku ?? "",
      name_ar: item?.labels?.ar ?? "",
      description_en: (item as CaseSpecialty | undefined)?.descriptions?.en ?? "",
      description_ku: (item as CaseSpecialty | undefined)?.descriptions?.ku ?? "",
      description_ar: (item as CaseSpecialty | undefined)?.descriptions?.ar ?? "",
      slug: item?.slug ?? "",
      is_active: item?.isActive ?? true,
      required_sections: "requiredSections" in (item ?? {}) && Array.isArray((item as CaseSpecialty).requiredSections) ? ((item as CaseSpecialty).requiredSections as string[]) : [],
    });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!formKind) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const payload: SpecialtyPayload = {
      name_en: form.name_en.trim(),
      name_ku: form.name_ku.trim() || null,
      name_ar: form.name_ar.trim() || null,
      description_en: form.description_en.trim() || null,
      description_ku: form.description_ku.trim() || null,
      description_ar: form.description_ar.trim() || null,
      slug: form.slug.trim() || null,
      is_active: form.is_active,
      ...(formKind === "specialty" ? { required_sections: form.required_sections.length > 0 ? form.required_sections : null } : {}),
    };
    try {
      if (formKind === "specialty") {
        if (editId) await caseAdminApi.updateSpecialty(editId, payload);
        else await caseAdminApi.createSpecialty(payload);
      } else {
        if (editId) await caseAdminApi.updateCategory(editId, payload);
        else await caseAdminApi.createCategory(payload);
      }
      setMessage(editId ? t.cases.admin.saved : t.cases.admin.created);
      setFormKind(null);
      setEditId(null);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(kind: Kind, item: CaseSpecialty | CaseCategory) {
    setBusy(true);
    setError(null);
    try {
      if (kind === "specialty") await caseAdminApi.updateSpecialty(item.id, { is_active: !item.isActive });
      else await caseAdminApi.updateCategory(item.id, { is_active: !item.isActive });
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function move(kind: Kind, list: Array<{ id: number }>, index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const ids = list.map((item) => item.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setBusy(true);
    try {
      if (kind === "specialty") await caseAdminApi.reorderSpecialties(ids);
      else await caseAdminApi.reorderCategories(ids);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    try {
      if (deleteTarget.kind === "specialty") await caseAdminApi.deleteSpecialty(deleteTarget.id);
      else await caseAdminApi.deleteCategory(deleteTarget.id);
      setMessage(t.cases.admin.deleted);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
      setDeleteTarget(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">{t.cases.admin.title}</p>
        <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink sm:text-[2rem]">{t.cases.admin.specialties}</h2>
        <p className="mt-1 max-w-2xl text-[13px] text-charcoal/65">{t.cases.admin.specialtiesSubtitle}</p>
      </div>

      {message && <Alert tone="success">{message}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      {formKind && (
        <Card>
          <h3 className="text-[15px] font-medium text-ink">{editId ? (formKind === "specialty" ? t.cases.admin.editSpecialty : t.cases.admin.editCategory) : (formKind === "specialty" ? t.cases.admin.addSpecialty : t.cases.admin.addCategory)}</h3>
          <form onSubmit={(event) => void save(event)} className="mt-4 flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={t.cases.admin.nameEn} htmlFor="tax-name-en" required>
                <Input id="tax-name-en" value={form.name_en} onChange={(event) => setForm((f) => ({ ...f, name_en: event.target.value }))} maxLength={140} dir="auto" required />
              </Field>
              <Field label={t.cases.admin.nameKu} htmlFor="tax-name-ku">
                <Input id="tax-name-ku" value={form.name_ku} onChange={(event) => setForm((f) => ({ ...f, name_ku: event.target.value }))} maxLength={140} dir="auto" />
              </Field>
              <Field label={t.cases.admin.nameAr} htmlFor="tax-name-ar">
                <Input id="tax-name-ar" value={form.name_ar} onChange={(event) => setForm((f) => ({ ...f, name_ar: event.target.value }))} maxLength={140} dir="auto" />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={t.cases.admin.descEn} htmlFor="tax-desc-en">
                <Textarea id="tax-desc-en" value={form.description_en} onChange={(event) => setForm((f) => ({ ...f, description_en: event.target.value }))} rows={2} dir="auto" />
              </Field>
              <Field label={t.cases.admin.descKu} htmlFor="tax-desc-ku">
                <Textarea id="tax-desc-ku" value={form.description_ku} onChange={(event) => setForm((f) => ({ ...f, description_ku: event.target.value }))} rows={2} dir="auto" />
              </Field>
              <Field label={t.cases.admin.descAr} htmlFor="tax-desc-ar">
                <Textarea id="tax-desc-ar" value={form.description_ar} onChange={(event) => setForm((f) => ({ ...f, description_ar: event.target.value }))} rows={2} dir="auto" />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t.cases.admin.slug} htmlFor="tax-slug">
                <Input id="tax-slug" value={form.slug} onChange={(event) => setForm((f) => ({ ...f, slug: event.target.value }))} maxLength={80} />
              </Field>
              <label className="flex items-center gap-2 self-end pb-2 text-[13px] text-charcoal">
                <input type="checkbox" checked={form.is_active} onChange={(event) => setForm((f) => ({ ...f, is_active: event.target.checked }))} className="h-4 w-4 accent-[#17191c]" />
                {t.cases.admin.active}
              </label>
            </div>
            {formKind === "specialty" && (
              <fieldset>
                <legend className="text-[13px] font-medium text-charcoal">{t.cases.admin.requiredSections}</legend>
                <p className="mt-1 text-[12px] text-muted">{t.cases.admin.requiredSectionsHint}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {SECTION_KEYS.map((key) => {
                    const checked = form.required_sections.includes(key);
                    return (
                      <label key={key} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] ${checked ? "border-ink bg-ink text-paper" : "border-hairline bg-paper text-charcoal"}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setForm((f) => ({ ...f, required_sections: checked ? f.required_sections.filter((s) => s !== key) : [...f.required_sections, key] }))}
                          className="sr-only"
                        />
                        {t.cases.admin.sectionsList[key]}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={busy || !form.name_en.trim()}>{busy ? <Spinner /> : null}{t.cases.admin.save}</Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => { setFormKind(null); setEditId(null); }}>{t.common.cancel}</Button>
            </div>
          </form>
        </Card>
      )}

      {loading ? (
        <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-medium text-ink">{t.cases.admin.specialtiesList}</h3>
              <Button type="button" size="sm" variant="secondary" onClick={() => openForm("specialty")}>{t.cases.admin.addSpecialty}</Button>
            </div>
            <ul className="mt-4 flex flex-col gap-2">
              {specialties.map((item, index) => (
                <li key={item.id} className="rounded-xl border border-hairline p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium text-ink" dir="auto">{item.labels?.[locale] || item.labels?.en || item.name}</p>
                      <p className="mt-0.5 text-[11px] text-muted">{item.slug} · {t.cases.admin.position}: <span className="ltr-numeric">{item.position}</span></p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <Badge tone={item.isActive ? "dark" : "outline"}>{item.isActive ? t.cases.admin.active : t.cases.admin.inactive}</Badge>
                        <Badge>{item.casesCount ?? 0} {t.cases.library.casesCount}</Badge>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button type="button" onClick={() => void move("specialty", specialties, index, -1)} disabled={index === 0 || busy} className="rounded-full border border-hairline px-2 py-0.5 text-[11px] disabled:opacity-40" aria-label={t.cases.admin.moveUp}>↑</button>
                      <button type="button" onClick={() => void move("specialty", specialties, index, 1)} disabled={index === specialties.length - 1 || busy} className="rounded-full border border-hairline px-2 py-0.5 text-[11px] disabled:opacity-40" aria-label={t.cases.admin.moveDown}>↓</button>
                      <button type="button" onClick={() => openForm("specialty", item)} className="rounded-full border border-hairline px-2.5 py-0.5 text-[11px] text-charcoal">{t.common.edit}</button>
                      <button type="button" onClick={() => void toggleActive("specialty", item)} className="rounded-full border border-hairline px-2.5 py-0.5 text-[11px] text-charcoal">{item.isActive ? t.cases.admin.deactivate : t.cases.admin.activate}</button>
                      <button type="button" onClick={() => setDeleteTarget({ kind: "specialty", id: item.id })} className="rounded-full border border-hairline px-2.5 py-0.5 text-[11px] text-charcoal">{t.cases.admin.delete}</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-medium text-ink">{t.cases.admin.categoriesList}</h3>
              <Button type="button" size="sm" variant="secondary" onClick={() => openForm("category")}>{t.cases.admin.addCategory}</Button>
            </div>
            <ul className="mt-4 flex flex-col gap-2">
              {categories.map((item, index) => (
                <li key={item.id} className="rounded-xl border border-hairline p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium text-ink" dir="auto">{item.labels?.[locale] || item.labels?.en || item.name}</p>
                      <p className="mt-0.5 text-[11px] text-muted">{item.slug} · {t.cases.admin.position}: <span className="ltr-numeric">{item.position}</span></p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <Badge tone={item.isActive ? "dark" : "outline"}>{item.isActive ? t.cases.admin.active : t.cases.admin.inactive}</Badge>
                        <Badge>{item.casesCount ?? 0} {t.cases.library.casesCount}</Badge>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button type="button" onClick={() => void move("category", categories, index, -1)} disabled={index === 0 || busy} className="rounded-full border border-hairline px-2 py-0.5 text-[11px] disabled:opacity-40" aria-label={t.cases.admin.moveUp}>↑</button>
                      <button type="button" onClick={() => void move("category", categories, index, 1)} disabled={index === categories.length - 1 || busy} className="rounded-full border border-hairline px-2 py-0.5 text-[11px] disabled:opacity-40" aria-label={t.cases.admin.moveDown}>↓</button>
                      <button type="button" onClick={() => openForm("category", item)} className="rounded-full border border-hairline px-2.5 py-0.5 text-[11px] text-charcoal">{t.common.edit}</button>
                      <button type="button" onClick={() => void toggleActive("category", item)} className="rounded-full border border-hairline px-2.5 py-0.5 text-[11px] text-charcoal">{item.isActive ? t.cases.admin.deactivate : t.cases.admin.activate}</button>
                      <button type="button" onClick={() => setDeleteTarget({ kind: "category", id: item.id })} className="rounded-full border border-hairline px-2.5 py-0.5 text-[11px] text-charcoal">{t.cases.admin.delete}</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t.cases.admin.deleteConfirm}
        confirmLabel={t.cases.admin.delete}
        cancelLabel={t.common.cancel}
        busy={busy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
