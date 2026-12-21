"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BrandMark } from "@/components/brand/BrandMark";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Spinner } from "@/components/ui/Spinner";
import { aiApi, streamAiAnswer } from "@/lib/api";
import { cn } from "@/lib/cn";
import { describeAiError } from "@/lib/errors";
import type { AiConversation, AiMessage, AiStatus } from "@/lib/types";
import { CopyIcon, MenuIcon, PencilIcon, PlusIcon, RefreshIcon, SendIcon, StopIcon, TrashIcon, CheckSmallIcon } from "./icons";
import { Markdown } from "./Markdown";

function fill(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

export function ChatView() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const canManage = Boolean(user?.permissions?.includes("ai.manage"));

  const [status, setStatus] = useState<AiStatus | null>(null);
  const [booting, setBooting] = useState(true);
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [streamText, setStreamText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [needsRetry, setNeedsRetry] = useState(false);
  const [privacyWarning, setPrivacyWarning] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<number | "all" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const tempIdRef = useRef(0);
  const nextTempId = () => {
    tempIdRef.current -= 1;
    return tempIdRef.current;
  };
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      setStatus(await aiApi.status());
    } catch {
      /* the main flow reports errors itself */
    }
  }, []);

  const refreshConversations = useCallback(async () => {
    try {
      setConversations(await aiApi.conversations());
    } catch {
      /* keep the previous list */
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [s, c] = await Promise.all([aiApi.status(), aiApi.conversations()]);
        if (cancelled) return;
        setStatus(s);
        setConversations(c);
      } catch (err) {
        if (!cancelled) setError(describeAiError(err, t));
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages, streamText]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  const available = status?.available ?? false;
  const maxChars = status?.max_input_chars ?? 4000;
  const lastAssistantId = useMemo(() => [...messages].reverse().find((m) => m.role === "assistant")?.id ?? null, [messages]);

  const openConversation = useCallback(
    async (id: number) => {
      if (busy) return;
      setDrawer(false);
      setError(null);
      setNeedsRetry(false);
      setPrivacyWarning(false);
      setActiveId(id);
      setMessages([]);
      try {
        const detail = await aiApi.conversation(id);
        setMessages(detail.messages);
        const last = detail.messages[detail.messages.length - 1];
        setNeedsRetry(last?.role === "user");
      } catch (err) {
        setError(describeAiError(err, t));
      }
    },
    [busy, t],
  );

  function startNewConversation() {
    if (busy) return;
    setActiveId(null);
    setMessages([]);
    setError(null);
    setNeedsRetry(false);
    setPrivacyWarning(false);
    setStreamText(null);
    setDrawer(false);
    textareaRef.current?.focus();
  }

  async function runTurn(conversationId: number, body: { text?: string }, optimisticId: number | null) {
    const controller = new AbortController();
    abortRef.current = controller;
    let streamed = "";
    let finished = false;
    let failed = false;

    setBusy(true);
    setStreamText("");

    try {
      await streamAiAnswer(
        conversationId,
        { ...body, language: locale },
        {
          onMeta: (meta) => {
            setPrivacyWarning(meta.privacy_warning);
            if (optimisticId !== null) {
              setMessages((list) => list.map((m) => (m.id === optimisticId ? meta.user_message : m)));
            }
          },
          onDelta: (piece) => {
            streamed += piece;
            setStreamText(streamed);
          },
          onDone: (message) => {
            finished = true;
            setMessages((list) => [...list, message]);
            setStreamText(null);
          },
          onError: (err) => {
            failed = true;
            setError(describeAiError(err, t));
            setNeedsRetry(true);
          },
        },
        controller.signal,
      );

      if (controller.signal.aborted && !finished) {
        if (streamed) {
          setMessages((list) => [
            ...list,
            { id: nextTempId(), role: "assistant", content: streamed, status: "stopped", sources: [], grounded: false, created_at: null },
          ]);
        }
        window.setTimeout(() => {
          void aiApi
            .conversation(conversationId)
            .then((detail) => setMessages(detail.messages))
            .catch(() => undefined);
        }, 900);
      } else if (!finished && !failed) {
        setError(t.ai.errors.AI_UNAVAILABLE);
        setNeedsRetry(true);
      }
    } catch (err) {
      // Rejected before the answer started (limits, validation, not configured, network).
      if (optimisticId !== null) {
        setMessages((list) => list.filter((m) => m.id !== optimisticId));
        if (body.text) setInput(body.text);
      }
      setError(describeAiError(err, t));
      setNeedsRetry(optimisticId === null);
    } finally {
      setBusy(false);
      setStreamText(null);
      abortRef.current = null;
      void refreshStatus();
      void refreshConversations();
    }
  }

  async function submit(override?: string) {
    const text = (override ?? input).trim();
    if (!text || busy || !available) return;

    setError(null);
    setNeedsRetry(false);
    setPrivacyWarning(false);
    setInput("");

    let id = activeId;

    if (id === null) {
      try {
        const created = await aiApi.createConversation(locale);
        id = created.id;
        setActiveId(id);
        setConversations((list) => [created, ...list]);
      } catch (err) {
        setInput(text);
        setError(describeAiError(err, t));
        return;
      }
    }

    const optimistic: AiMessage = { id: nextTempId(), role: "user", content: text, status: null, sources: [], grounded: false, created_at: null };
    setMessages((list) => [...list, optimistic]);
    await runTurn(id, { text }, optimistic.id);
  }

  async function regenerate() {
    if (busy || activeId === null) return;
    setError(null);
    setNeedsRetry(false);
    setMessages((list) => (list[list.length - 1]?.role === "assistant" ? list.slice(0, -1) : list));
    await runTurn(activeId, {}, null);
  }

  function stop() {
    abortRef.current?.abort();
  }

  async function copy(message: AiMessage) {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      window.setTimeout(() => setCopiedId((current) => (current === message.id ? null : current)), 1600);
    } catch {
      /* clipboard unavailable */
    }
  }

  async function saveRename(id: number) {
    const title = renameValue.trim();
    setRenamingId(null);
    if (!title) return;
    try {
      const updated = await aiApi.renameConversation(id, title);
      setConversations((list) => list.map((c) => (c.id === id ? updated : c)));
    } catch (err) {
      setError(describeAiError(err, t));
    }
  }

  async function confirmDelete() {
    if (deleteTarget === null) return;
    setDeleting(true);
    try {
      if (deleteTarget === "all") {
        await aiApi.deleteAllConversations();
        setConversations([]);
        startNewConversation();
      } else {
        await aiApi.deleteConversation(deleteTarget);
        setConversations((list) => list.filter((c) => c.id !== deleteTarget));
        if (activeId === deleteTarget) startNewConversation();
      }
    } catch (err) {
      setError(describeAiError(err, t));
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
  };

  if (booting) {
    return (
      <div className="flex min-h-[50dvh] items-center justify-center text-violet-deep">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  const sidebar = (
    <div className="flex h-full flex-col gap-3">
      <Button variant="accent" size="md" onClick={startNewConversation} className="w-full" disabled={busy || !available}>
        <PlusIcon className="h-4 w-4" />
        {t.ai.chat.newChat}
      </Button>

      <p className="px-1 pt-1 text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{t.ai.chat.conversations}</p>

      <ul className="-mx-1 flex-1 space-y-1 overflow-y-auto px-1">
        {conversations.length === 0 && <li className="px-2 py-3 text-[13px] leading-6 text-charcoal/60">{t.ai.chat.noConversations}</li>}
        {conversations.map((conversation) => {
          const active = conversation.id === activeId;
          return (
            <li key={conversation.id}>
              {renamingId === conversation.id ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void saveRename(conversation.id);
                  }}
                  className="flex items-center gap-1 rounded-2xl bg-paper p-1.5 ring-1 ring-violet"
                >
                  <input
                    autoFocus
                    value={renameValue}
                    maxLength={160}
                    onChange={(event) => setRenameValue(event.target.value)}
                    onBlur={() => void saveRename(conversation.id)}
                    className="min-w-0 flex-1 bg-transparent px-2 text-[13.5px] text-ink outline-none"
                  />
                  <button type="submit" aria-label={t.ai.admin.save} className="rounded-full p-1.5 text-violet-deep hover:bg-lilac">
                    <CheckSmallIcon className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <div className={cn("group flex items-center gap-1 rounded-2xl px-1 transition-colors", active ? "bg-paper shadow-sm ring-1 ring-violet/30" : "hover:bg-paper/70")}>
                  <button type="button" onClick={() => void openConversation(conversation.id)} className="min-w-0 flex-1 truncate px-2.5 py-2.5 text-start text-[13.5px] text-ink">
                    {conversation.title || t.ai.chat.untitled}
                  </button>
                  <button
                    type="button"
                    aria-label={t.ai.chat.rename}
                    onClick={() => {
                      setRenamingId(conversation.id);
                      setRenameValue(conversation.title ?? "");
                    }}
                    className="rounded-full p-1.5 text-muted opacity-100 hover:bg-lilac hover:text-violet-deep sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                  >
                    <PencilIcon className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={t.ai.chat.delete}
                    onClick={() => setDeleteTarget(conversation.id)}
                    className="rounded-full p-1.5 text-muted opacity-100 hover:bg-lilac hover:text-violet-deep sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {conversations.length > 0 && (
        <button type="button" onClick={() => setDeleteTarget("all")} className="px-2 py-1 text-start text-[12px] font-medium text-muted hover:text-violet-deep">
          {t.ai.chat.deleteAll}
        </button>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-ink sm:text-3xl">{t.ai.chat.title}</h1>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-6 text-charcoal/70">{t.ai.chat.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          {status && (
            <span className="rounded-full bg-lilac px-3.5 py-1.5 text-[12px] font-semibold text-violet-deep">
              {status.quota.unlimited ? t.ai.chat.unlimited : fill(t.ai.chat.remaining, { count: status.quota.messages_remaining ?? 0 })}
            </span>
          )}
          <Button href="/assistant/study" variant="secondary" size="sm">
            {t.ai.chat.openStudy}
          </Button>
        </div>
      </header>

      {!available ? (
        <section className="rounded-[2rem] bg-lilac px-6 py-14 text-center sm:px-12">
          <BrandMark className="mx-auto h-16" />
          <h2 className="mt-5 text-xl font-bold text-ink">{status && !status.enabled ? t.ai.chat.disabledTitle : t.ai.chat.notConfiguredTitle}</h2>
          <p className="mx-auto mt-2 max-w-md text-[14px] leading-7 text-charcoal/70">{status && !status.enabled ? t.ai.chat.disabledBody : t.ai.chat.notConfiguredBody}</p>
          {canManage && (
            <div className="mt-6">
              <Button href="/admin/ai" variant="accent">
                {t.ai.chat.notConfiguredAdmin}
              </Button>
            </div>
          )}
          {error && <Alert tone="error" className="mx-auto mt-6 max-w-md text-start">{error}</Alert>}
        </section>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <aside className="hidden rounded-[2rem] bg-lilac p-4 lg:block lg:max-h-[calc(100dvh-9rem)] lg:min-h-[28rem] lg:sticky lg:top-24">{sidebar}</aside>

          {drawer && (
            <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
              <button type="button" aria-label={t.common.close} className="absolute inset-0 bg-ink/40" onClick={() => setDrawer(false)} />
              <div className="absolute inset-y-0 start-0 w-[82%] max-w-xs bg-lilac p-4 shadow-soft">{sidebar}</div>
            </div>
          )}

          <section className="flex min-h-[28rem] flex-col rounded-[2rem] border border-hairline bg-paper">
            <div className="flex items-center gap-2 border-b border-hairline px-4 py-3 lg:hidden">
              <button type="button" onClick={() => setDrawer(true)} className="inline-flex items-center gap-2 rounded-full bg-lilac px-3.5 py-2 text-[13px] font-semibold text-violet-deep">
                <MenuIcon className="h-4 w-4" />
                {t.ai.chat.chooseConversation}
              </button>
            </div>

            <div className="flex-1 space-y-5 px-4 py-6 sm:px-8">
              {messages.length === 0 && streamText === null ? (
                <div className="mx-auto flex max-w-2xl flex-col items-center py-6 text-center">
                  <BrandMark className="h-16" />
                  <h2 className="mt-5 text-xl font-bold text-ink sm:text-2xl">{t.ai.chat.emptyTitle}</h2>
                  <p className="mt-2 text-[14px] text-charcoal/65">{t.ai.chat.emptyBody}</p>
                  <div className="mt-7 grid w-full gap-3 sm:grid-cols-2">
                    {t.ai.chat.starters.map((starter, index) => (
                      <button
                        key={starter}
                        type="button"
                        onClick={() => void submit(starter)}
                        disabled={busy}
                        className={cn(
                          "rounded-3xl px-5 py-4 text-start text-[13.5px] leading-6 text-charcoal transition hover:-translate-y-0.5 hover:shadow-soft disabled:opacity-50",
                          index % 2 === 0 ? "bg-lilac" : "bg-aqua",
                        )}
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {messages.map((message) => (
                    <MessageBubble
                      key={message.id}
                      message={message}
                      isLastAssistant={message.id === lastAssistantId && !busy}
                      copied={copiedId === message.id}
                      onCopy={() => void copy(message)}
                      onRegenerate={() => void regenerate()}
                    />
                  ))}
                  {streamText !== null && (
                    <div className="flex gap-3">
                      <BrandMark className="mt-1 h-7 shrink-0" />
                      <div className="min-w-0 max-w-[46rem] rounded-3xl bg-lilac px-5 py-4">
                        {streamText ? <Markdown>{streamText}</Markdown> : <p className="flex items-center gap-2 text-[13.5px] text-violet-deep"><Spinner /> {t.ai.chat.thinking}</p>}
                      </div>
                    </div>
                  )}
                </>
              )}

              {error && (
                <Alert tone="error">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span>{error}</span>
                    {needsRetry && activeId !== null && (
                      <Button size="sm" variant="secondary" onClick={() => void regenerate()} disabled={busy}>
                        <RefreshIcon className="h-3.5 w-3.5" />
                        {t.ai.chat.retry}
                      </Button>
                    )}
                  </div>
                </Alert>
              )}
              <div ref={bottomRef} />
            </div>

            <div className="sticky bottom-0 rounded-b-[2rem] border-t border-hairline bg-paper/95 px-3 pb-3 pt-3 backdrop-blur sm:px-6 sm:pb-5">
              {privacyWarning && <p className="mb-2 rounded-2xl bg-aqua px-4 py-2 text-[12.5px] text-charcoal">{t.ai.chat.privacy}</p>}
              <div className="flex items-end gap-2 rounded-[1.75rem] border border-hairline bg-soft p-2 focus-within:border-violet focus-within:ring-2 focus-within:ring-violet/20">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(event) => setInput(event.target.value.slice(0, maxChars))}
                  onKeyDown={onKeyDown}
                  rows={1}
                  placeholder={t.ai.chat.placeholder}
                  aria-label={t.ai.chat.placeholder}
                  className="max-h-44 min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5 text-[14.5px] leading-6 text-ink outline-none placeholder:text-muted"
                />
                {busy ? (
                  <button type="button" onClick={stop} aria-label={t.ai.chat.stop} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-paper hover:bg-violet-deep">
                    <StopIcon className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void submit()}
                    disabled={!input.trim()}
                    aria-label={t.ai.chat.send}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-violet-grad text-paper shadow-soft transition hover:brightness-105 disabled:opacity-40"
                  >
                    <SendIcon className="h-5 w-5 rtl:-scale-x-100" />
                  </button>
                )}
              </div>
              <div className="mt-2 flex items-start justify-between gap-3 px-2">
                <p className="text-[11.5px] leading-5 text-muted">{t.ai.chat.disclaimer}</p>
                {input.length > maxChars * 0.8 && <span className="shrink-0 text-[11.5px] text-muted ltr-numeric">{fill(t.ai.chat.characters, { count: input.length, max: maxChars })}</span>}
              </div>
            </div>
          </section>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteTarget === "all" ? t.ai.chat.deleteAllTitle : t.ai.chat.deleteTitle}
        body={deleteTarget === "all" ? t.ai.chat.deleteAllBody : t.ai.chat.deleteBody}
        confirmLabel={t.ai.chat.delete}
        cancelLabel={t.common.cancel}
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function MessageBubble({
  message,
  isLastAssistant,
  copied,
  onCopy,
  onRegenerate,
}: {
  message: AiMessage;
  isLastAssistant: boolean;
  copied: boolean;
  onCopy: () => void;
  onRegenerate: () => void;
}) {
  const { t } = useI18n();

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-3xl rounded-ee-lg bg-violet-grad px-5 py-3 text-[14.5px] leading-7 text-paper shadow-soft sm:max-w-[38rem]">{message.content}</div>
      </div>
    );
  }

  return (
    <div className="flex gap-3">
      <BrandMark className="mt-1 h-7 shrink-0" />
      <div className="min-w-0 max-w-[46rem] flex-1">
        <div className="rounded-3xl rounded-ss-lg bg-lilac px-5 py-4">
          <Markdown>{message.content}</Markdown>
          {message.status === "stopped" && <p className="mt-2 text-[12px] font-medium text-muted">{t.ai.chat.stopped}</p>}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2 px-1">
          <span className={cn("rounded-full px-3 py-1 text-[11.5px] font-semibold", message.grounded ? "bg-aqua text-charcoal" : "bg-mist text-charcoal/70")}>
            {message.grounded ? t.ai.chat.grounded : t.ai.chat.general}
          </span>
          <button type="button" onClick={onCopy} className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium text-charcoal/70 hover:bg-lilac hover:text-violet-deep">
            {copied ? <CheckSmallIcon className="h-3.5 w-3.5" /> : <CopyIcon className="h-3.5 w-3.5" />}
            {copied ? t.ai.chat.copied : t.ai.chat.copy}
          </button>
          {isLastAssistant && message.id > 0 && (
            <button type="button" onClick={onRegenerate} className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium text-charcoal/70 hover:bg-lilac hover:text-violet-deep">
              <RefreshIcon className="h-3.5 w-3.5" />
              {t.ai.chat.regenerate}
            </button>
          )}
        </div>

        {message.sources.length > 0 && (
          <details className="mt-2 rounded-2xl bg-aqua/70 px-4 py-2.5 text-[12.5px]">
            <summary className="cursor-pointer font-semibold text-charcoal">
              {t.ai.chat.sources} ({message.sources.length})
            </summary>
            <ul className="mt-2 space-y-2">
              {message.sources.map((source) => (
                <li key={`${source.id}-${source.position}`} className="leading-6 text-charcoal/80">
                  <span className="me-2 inline-flex rounded-full bg-paper px-2 py-0.5 text-[11px] font-bold text-violet-deep ltr-numeric">{source.id}</span>
                  <span className="font-semibold text-ink">{source.title}</span>
                  <p className="mt-0.5 text-charcoal/65">{source.excerpt}</p>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
  );
}
