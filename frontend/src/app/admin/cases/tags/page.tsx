"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { caseAdminApi } from "@/lib/api";
import { describeApiError } from "@/lib/errors";
import { useI18n } from "@/components/providers/I18nProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import type { CaseTag } from "@/lib/types";

export default function AdminTagsPage() {
  const { t, locale } = useI18n();
  const [tags, setTags] = useState<CaseTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name_en: "", name_ku: "", name_ar: "" });
  const [editId, setEditId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CaseTag | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setTags(await caseAdminApi.tags());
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

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!form.name_en.trim()) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const payload = { name_en: form.name_en.trim(), name_ku: form.name_ku.trim() || null, name_ar: form.name_ar.trim() || null };
      if (editId) await caseAdminApi.updateTag(editId, payload);
      else await caseAdminApi.createTag(payload);
      setMessage(editId ? t.cases.admin.saved : t.cases.admin.created);
      setForm({ name_en: "", name_ku: "", name_ar: "" });
      setEditId(null);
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
    try {
      await caseAdminApi.deleteTag(deleteTarget.id);
      setDeleteTarget(null);
      setMessage(t.cases.admin.deleted);
      await load();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">{t.cases.admin.title}</p>
        <h2 className="mt-2 text-2xl font-medium tracking-tight text-ink sm:text-[2rem]">{t.cases.admin.tags}</h2>
        <p className="mt-1 max-w-2xl text-[13px] text-charcoal/65">{t.cases.admin.tagsSubtitle}</p>
      </div>

      {message && <Alert tone="success">{message}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      <Card>
        <h3 className="text-[15px] font-medium text-ink">{editId ? t.cases.admin.editTag : t.cases.admin.addTag}</h3>
        <form onSubmit={(event) => void save(event)} className="mt-4 grid gap-3 sm:grid-cols-3">
          <Field label={t.cases.admin.nameEn} htmlFor="tag-en" required>
            <Input id="tag-en" value={form.name_en} onChange={(event) => setForm((f) => ({ ...f, name_en: event.target.value }))} maxLength={120} dir="auto" required />
          </Field>
          <Field label={t.cases.admin.nameKu} htmlFor="tag-ku">
            <Input id="tag-ku" value={form.name_ku} onChange={(event) => setForm((f) => ({ ...f, name_ku: event.target.value }))} maxLength={120} dir="auto" />
          </Field>
          <Field label={t.cases.admin.nameAr} htmlFor="tag-ar">
            <Input id="tag-ar" value={form.name_ar} onChange={(event) => setForm((f) => ({ ...f, name_ar: event.target.value }))} maxLength={120} dir="auto" />
          </Field>
          <div className="flex gap-2 sm:col-span-3">
            <Button type="submit" size="sm" disabled={busy || !form.name_en.trim()}>{busy ? <Spinner /> : null}{t.cases.admin.save}</Button>
            {editId && <Button type="button" size="sm" variant="secondary" onClick={() => { setEditId(null); setForm({ name_en: "", name_ku: "", name_ar: "" }); }}>{t.common.cancel}</Button>}
          </div>
        </form>
      </Card>

      {loading ? (
        <div className="flex justify-center py-16 text-charcoal" role="status"><Spinner /></div>
      ) : tags.length === 0 ? (
        <p className="text-[13px] text-charcoal/65">{t.cases.admin.noTags}</p>
      ) : (
        <Card>
          <ul className="flex flex-col gap-2">
            {tags.map((tag) => (
              <li key={tag.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline p-3">
                <div>
                  <p className="text-[13.5px] font-medium text-ink" dir="auto">#{tag.labels?.[locale] || tag.labels?.en || tag.name}</p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {tag.slug} · {t.cases.admin.tagCases}: <span className="ltr-numeric">{tag.casesCount ?? 0}</span>
                    {tag.labels?.ku ? ` · ${tag.labels.ku}` : ""}{tag.labels?.ar ? ` · ${tag.labels.ar}` : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setEditId(tag.id); setForm({ name_en: tag.labels?.en ?? tag.name, name_ku: tag.labels?.ku ?? "", name_ar: tag.labels?.ar ?? "" }); }} className="rounded-full border border-hairline px-2.5 py-1 text-[11px] text-charcoal">{t.cases.admin.editTag}</button>
                  <button type="button" onClick={() => setDeleteTarget(tag)} className="rounded-full border border-hairline px-2.5 py-1 text-[11px] text-charcoal">{t.cases.admin.delete}</button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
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
