"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field, inputClasses } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { StatTile } from "@/components/ui/StatTile";
import { aiAdminApi } from "@/lib/api";
import { describeAiError } from "@/lib/errors";
import type { AiAdminSettings, AiAdminSettingsPayload, AiUsageSummary } from "@/lib/types";

function fill(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

function Toggle({ id, checked, onChange, label }: { id: string; checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-lilac px-4 py-3.5 text-[14px] font-semibold text-ink">
      <span>{label}</span>
      <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-5 w-9 cursor-pointer accent-[#8b6cf0]" />
    </label>
  );
}

export function AdminAiSettings() {
  const { t } = useI18n();
  const { user } = useAuth();
  const a = t.ai.admin;
  const allowed = Boolean(user?.permissions?.includes("ai.manage"));

  const [payload, setPayload] = useState<AiAdminSettingsPayload | null>(null);
  const [form, setForm] = useState<AiAdminSettings | null>(null);
  const [usage, setUsage] = useState<AiUsageSummary | null>(null);
  const [days, setDays] = useState(14);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [settings, usageData] = await Promise.all([aiAdminApi.settings(), aiAdminApi.usage(days)]);
      setPayload(settings);
      setForm(settings.settings);
      setUsage(usageData);
    } catch (err) {
      setMessage({ tone: "error", text: describeAiError(err, t) });
    } finally {
      setLoading(false);
    }
  }, [days, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (allowed) void load();
    else setLoading(false);
  }, [allowed, load]);

  if (!allowed) {
    return <Alert tone="error" title={t.admin.forbiddenTitle}>{t.admin.forbiddenBody}</Alert>;
  }

  if (loading || !form || !payload) {
    return (
      <div className="flex min-h-[40dvh] items-center justify-center text-violet-deep">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setMessage(null);
    try {
      const updated = await aiAdminApi.updateSettings({ ...form, model: form.model?.trim() ? form.model.trim() : null });
      setPayload(updated);
      setForm(updated.settings);
      setMessage({ tone: "success", text: a.saved });
    } catch (err) {
      setMessage({ tone: "error", text: describeAiError(err, t) });
    } finally {
      setSaving(false);
    }
  }

  async function test() {
    setTesting(true);
    setMessage(null);
    try {
      const result = await aiAdminApi.test();
      setMessage({ tone: "success", text: fill(a.testOk, { model: result.model, ms: result.latency_ms }) });
      void load();
    } catch (err) {
      setMessage({ tone: "error", text: describeAiError(err, t) });
    } finally {
      setTesting(false);
    }
  }

  const set = <K extends keyof AiAdminSettings>(key: K, value: AiAdminSettings[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));
  const maxRequests = Math.max(1, ...(usage?.daily.map((d) => d.requests) ?? [1]));

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold text-ink sm:text-3xl">{a.settingsTitle}</h1>
        <p className="mt-1.5 max-w-2xl text-[14px] leading-6 text-charcoal/70">{a.settingsSubtitle}</p>
      </header>

      {message && <Alert tone={message.tone}>{message.text}</Alert>}

      <section className="grid gap-4 rounded-[2rem] bg-lilac p-5 sm:grid-cols-3 sm:p-7">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{a.provider}</p>
          <p className="mt-1 text-lg font-bold text-ink">{payload.provider.name === "none" ? a.providerNone : payload.provider.name}</p>
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{a.model}</p>
          <p className="mt-1 break-all text-lg font-bold text-ink" dir="ltr">{payload.provider.effective_model || "—"}</p>
        </div>
        <div className="flex items-end justify-between gap-3">
          <span className="rounded-full bg-paper px-3.5 py-1.5 text-[12px] font-semibold text-charcoal">{payload.provider.configured ? a.configured : a.notConfigured}</span>
          <Button size="sm" variant="primary" onClick={() => void test()} disabled={testing || !payload.provider.configured}>
            {testing ? <Spinner /> : null}
            {testing ? a.testing : a.test}
          </Button>
        </div>
      </section>

      <form onSubmit={save} className="grid gap-5 rounded-[2rem] border border-hairline bg-paper p-5 sm:grid-cols-2 sm:p-7">
        <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
          <Toggle id="ai-enabled" checked={form.enabled} onChange={(v) => set("enabled", v)} label={a.enabled} />
          <Toggle id="ai-knowledge" checked={form.knowledge_enabled} onChange={(v) => set("knowledge_enabled", v)} label={a.knowledgeEnabled} />
          <Toggle id="ai-study" checked={form.study_enabled} onChange={(v) => set("study_enabled", v)} label={a.studyEnabled} />
        </div>

        <Field label={a.dailyMessages} htmlFor="ai-daily-messages">
          <input id="ai-daily-messages" type="number" min={1} max={1000} value={form.daily_messages} onChange={(e) => set("daily_messages", Number(e.target.value))} className={inputClasses} />
        </Field>
        <Field label={a.dailyTokens} htmlFor="ai-daily-tokens">
          <input id="ai-daily-tokens" type="number" min={1000} max={5000000} step={1000} value={form.daily_tokens} onChange={(e) => set("daily_tokens", Number(e.target.value))} className={inputClasses} />
        </Field>
        <Field label={a.perMinute} htmlFor="ai-per-minute">
          <input id="ai-per-minute" type="number" min={1} max={60} value={form.per_minute} onChange={(e) => set("per_minute", Number(e.target.value))} className={inputClasses} />
        </Field>
        <Field label={a.modelOverride} htmlFor="ai-model" hint={`${a.modelHint} ${a.defaultModel}: ${payload.provider.default_model || "—"}`}>
          <input id="ai-model" dir="ltr" value={form.model ?? ""} maxLength={80} onChange={(e) => set("model", e.target.value)} className={inputClasses} />
        </Field>

        <div className="sm:col-span-2">
          <Button type="submit" variant="accent" size="lg" disabled={saving}>
            {saving ? <Spinner /> : null}
            {a.save}
          </Button>
        </div>
      </form>

      <section className="rounded-[2rem] border border-hairline bg-paper p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-ink">{a.usageTitle}</h2>
          <Select value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-auto" aria-label={a.usageTitle}>
            {[7, 14, 30].map((d) => (
              <option key={d} value={d}>
                {fill(a.days, { days: d })}
              </option>
            ))}
          </Select>
        </div>

        {usage && (
          <>
            <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatTile label={a.chatRequests} value={usage.totals.chat_requests} />
              <StatTile label={a.studyRequests} value={usage.totals.study_requests} />
              <StatTile label={a.activeUsers} value={usage.totals.active_users} />
              <StatTile label={a.errors} value={usage.totals.errors} />
              <StatTile label={a.tokens} value={usage.totals.input_tokens + usage.totals.output_tokens} />
              <StatTile label={a.avgLatency} value={`${usage.totals.avg_latency_ms} ms`} />
              <StatTile label={t.ai.admin.docs} value={`${usage.documents.ready}/${usage.documents.total}`} />
            </div>

            {usage.daily.length === 0 ? (
              <p className="mt-6 rounded-3xl bg-lilac px-5 py-5 text-[13.5px] text-charcoal/70">{a.noUsage}</p>
            ) : (
              <div className="mt-6 flex h-28 items-end gap-1.5" role="img" aria-label={a.usageTitle}>
                {usage.daily.map((day) => (
                  <div key={day.date} title={`${day.date}: ${day.requests}`} className="flex-1 rounded-t-lg bg-violet-grad" style={{ height: `${Math.max(6, (day.requests / maxRequests) * 100)}%` }} />
                ))}
              </div>
            )}

            <div className="mt-6 grid gap-6 md:grid-cols-2">
              <div>
                <h3 className="mb-2 text-[14px] font-bold text-ink">{a.topUsers}</h3>
                <ul className="grid gap-2">
                  {usage.top_users.length === 0 && <li className="text-[13px] text-muted">—</li>}
                  {usage.top_users.map((u) => (
                    <li key={u.user_id} className="flex items-center justify-between gap-3 rounded-2xl bg-lilac px-4 py-2.5 text-[13.5px]">
                      <span className="truncate text-ink">{u.name}</span>
                      <span className="shrink-0 font-semibold text-violet-deep ltr-numeric">{u.requests}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="mb-2 text-[14px] font-bold text-ink">{a.errorCodes}</h3>
                <ul className="grid gap-2">
                  {usage.errors.length === 0 && <li className="text-[13px] text-muted">—</li>}
                  {usage.errors.map((e) => (
                    <li key={e.code ?? "unknown"} className="flex items-center justify-between gap-3 rounded-2xl bg-aqua px-4 py-2.5 text-[13px]">
                      <span className="truncate text-ink" dir="ltr">{e.code ?? "—"}</span>
                      <span className="shrink-0 font-semibold ltr-numeric">{e.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
