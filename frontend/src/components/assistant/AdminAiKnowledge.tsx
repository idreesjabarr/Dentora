"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Field, inputClasses } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { Textarea } from "@/components/ui/Textarea";
import { aiAdminApi } from "@/lib/api";
import { describeAiError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import type { AiDocument } from "@/lib/types";

function fill(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

export function AdminAiKnowledge() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const a = t.ai.admin;
  const allowed = Boolean(user?.permissions?.includes("ai.manage"));

  const [docs, setDocs] = useState<AiDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AiDocument | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [language, setLanguage] = useState("");
  const [visibility, setVisibility] = useState("all");
  const [license, setLicense] = useState("");
  const [pasted, setPasted] = useState("");
  const [rights, setRights] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState("");

  const load = useCallback(async () => {
    try {
      setDocs(await aiAdminApi.documents());
    } catch (err) {
      setMessage({ tone: "error", text: describeAiError(err, t) });
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (allowed) void load();
    else setLoading(false);
  }, [allowed, load]);

  if (!allowed) {
    return <Alert tone="error" title={t.admin.forbiddenTitle}>{t.admin.forbiddenBody}</Alert>;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file && !pasted.trim()) return;

    const form = new FormData();
    form.set("title", title.trim());
    if (description.trim()) form.set("description", description.trim());
    if (language) form.set("language", language);
    form.set("visibility", visibility);
    if (license.trim()) form.set("license_note", license.trim());
    form.set("rights_confirmed", rights ? "1" : "0");
    if (file) form.set("file", file);
    else form.set("text", pasted.trim());

    setUploading(true);
    setMessage(null);
    try {
      const created = await aiAdminApi.addDocument(form);
      setDocs((list) => [created, ...list]);
      setTitle("");
      setDescription("");
      setLicense("");
      setPasted("");
      setRights(false);
      setFileName("");
      if (fileRef.current) fileRef.current.value = "";
      setMessage({ tone: "success", text: a.added });
    } catch (err) {
      setMessage({ tone: "error", text: describeAiError(err, t) });
    } finally {
      setUploading(false);
    }
  }

  async function toggle(doc: AiDocument) {
    try {
      const updated = await aiAdminApi.updateDocument(doc.id, { status: doc.status === "ready" ? "disabled" : "ready" });
      setDocs((list) => list.map((d) => (d.id === doc.id ? updated : d)));
    } catch (err) {
      setMessage({ tone: "error", text: describeAiError(err, t) });
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await aiAdminApi.deleteDocument(deleteTarget.id);
      setDocs((list) => list.filter((d) => d.id !== deleteTarget.id));
    } catch (err) {
      setMessage({ tone: "error", text: describeAiError(err, t) });
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  const statusLabel: Record<AiDocument["status"], string> = {
    ready: a.statusReady,
    disabled: a.statusDisabled,
    failed: a.statusFailed,
    processing: a.statusProcessing,
  };

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold text-ink sm:text-3xl">{a.knowledgeTitle}</h1>
        <p className="mt-1.5 max-w-2xl text-[14px] leading-6 text-charcoal/70">{a.knowledgeSubtitle}</p>
      </header>

      {message && <Alert tone={message.tone}>{message.text}</Alert>}

      <form onSubmit={submit} className="grid gap-5 rounded-[2rem] bg-lilac p-5 sm:grid-cols-2 sm:p-7">
        <h2 className="text-lg font-bold text-ink sm:col-span-2">{a.addDocument}</h2>
        <Field label={a.docTitle} htmlFor="kb-title" required>
          <input id="kb-title" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} className={inputClasses} />
        </Field>
        <Field label={a.licenseNote} htmlFor="kb-license" optionalLabel={t.common.optional}>
          <input id="kb-license" maxLength={300} value={license} onChange={(e) => setLicense(e.target.value)} placeholder={a.licensePlaceholder} className={inputClasses} />
        </Field>
        <Field label={a.docDescription} htmlFor="kb-desc" optionalLabel={t.common.optional} className="sm:col-span-2">
          <input id="kb-desc" maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClasses} />
        </Field>
        <Field label={a.docLanguage} htmlFor="kb-lang" optionalLabel={t.common.optional}>
          <Select id="kb-lang" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="">—</option>
            <option value="ku">{t.languages.ku}</option>
            <option value="ar">{t.languages.ar}</option>
            <option value="en">{t.languages.en}</option>
          </Select>
        </Field>
        <Field label={a.docVisibility} htmlFor="kb-vis">
          <Select id="kb-vis" value={visibility} onChange={(e) => setVisibility(e.target.value)}>
            <option value="all">{a.visAll}</option>
            <option value="staff">{a.visStaff}</option>
          </Select>
        </Field>
        <Field label={a.file} htmlFor="kb-file" optionalLabel={t.common.optional}>
          <input
            id="kb-file"
            ref={fileRef}
            type="file"
            accept=".txt,.md,.markdown,.pdf"
            onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")}
            className="block w-full text-[13px] text-charcoal file:me-3 file:rounded-full file:border-0 file:bg-paper file:px-4 file:py-2 file:text-[13px] file:font-semibold file:text-violet-deep"
          />
        </Field>
        <Field label={a.orPaste} htmlFor="kb-text" optionalLabel={t.common.optional}>
          <Textarea id="kb-text" value={pasted} disabled={Boolean(fileName)} onChange={(e) => setPasted(e.target.value)} className="min-h-28" />
        </Field>
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-paper px-4 py-3 text-[13px] leading-6 text-charcoal sm:col-span-2">
          <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} className="mt-1.5 accent-[#8b6cf0]" />
          <span>{a.rights}</span>
        </label>
        <div className="sm:col-span-2">
          <Button type="submit" variant="accent" size="lg" disabled={uploading || !title.trim() || !rights || (!fileName && !pasted.trim())}>
            {uploading ? (
              <>
                <Spinner /> {a.uploading}
              </>
            ) : (
              a.upload
            )}
          </Button>
        </div>
      </form>

      <section>
        <h2 className="text-lg font-bold text-ink">{a.docs}</h2>
        {loading ? (
          <div className="mt-4 flex justify-center text-violet-deep">
            <Spinner className="h-6 w-6" />
          </div>
        ) : docs.length === 0 ? (
          <p className="mt-3 rounded-3xl bg-lilac px-5 py-6 text-[13.5px] text-charcoal/70">{a.noDocs}</p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {docs.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-hairline bg-paper px-5 py-4">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-bold text-ink">{doc.title}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-charcoal/65">
                    <Badge tone={doc.status === "ready" ? "dark" : "outline"}>{statusLabel[doc.status]}</Badge>
                    <span className="ltr-numeric">{fill(a.chunks, { count: doc.chunk_count })}</span>
                    <span className="ltr-numeric">{fill(a.chars, { count: doc.char_count })}</span>
                    <span>{doc.visibility === "staff" ? a.visStaff : a.visAll}</span>
                    <span>{formatDateTime(doc.created_at, locale)}</span>
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => void toggle(doc)}>
                    {doc.status === "ready" ? a.disable : a.enable}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(doc)}>
                    {t.common.delete}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={a.deleteDocTitle}
        body={a.deleteDocBody}
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
