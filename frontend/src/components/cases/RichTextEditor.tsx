"use client";

import { useEffect, useRef } from "react";
import { useI18n } from "@/components/providers/I18nProvider";
import { cn } from "@/lib/cn";

interface RichTextEditorProps {
  id: string;
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: string;
  disabled?: boolean;
  label?: string;
}

/**
 * Lightweight structured rich-text editor built on contentEditable.
 * The backend sanitises every HTML string with an allowlist before storing it.
 */
export function RichTextEditor({ id, value, onChange, placeholder, minHeight = "min-h-32", disabled, label }: RichTextEditorProps) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== value) {
      ref.current.innerHTML = value || "";
    }
  }, [value]);

  function exec(command: string, argument?: string) {
    if (disabled) return;
    ref.current?.focus();
    document.execCommand(command, false, argument);
    if (ref.current) onChange(ref.current.innerHTML);
  }

  function insertLink() {
    if (disabled) return;
    const url = window.prompt(t.cases.authoring.fields.refUrl);
    if (!url) return;
    const trimmed = url.trim();
    if (!/^(https?:\/\/|mailto:|\/)/i.test(trimmed)) return;
    exec("createLink", trimmed);
  }

  function handlePaste(event: React.ClipboardEvent<HTMLDivElement>) {
    event.preventDefault();
    const text = event.clipboardData.getData("text/plain");
    if (!text) return;
    document.execCommand("insertText", false, text);
    if (ref.current) onChange(ref.current.innerHTML);
  }

  const tools: Array<{ label: string; title: string; command?: string; argument?: string; link?: boolean }> = [
    { label: "B", title: t.cases.authoring.fields.title, command: "bold" },
    { label: "I", title: t.cases.authoring.fields.summary, command: "italic" },
    { label: "H2", title: t.cases.detail.overview, command: "formatBlock", argument: "h2" },
    { label: "H3", title: t.cases.detail.discussion, command: "formatBlock", argument: "h3" },
    { label: "¶", title: t.cases.authoring.fields.overview, command: "formatBlock", argument: "p" },
    { label: "•", title: t.cases.detail.learningPoints, command: "insertUnorderedList" },
    { label: "1.", title: t.cases.detail.steps, command: "insertOrderedList" },
    { label: "🔗", title: t.cases.authoring.fields.refUrl, link: true },
  ];

  function runTool(tool: { command?: string; argument?: string; link?: boolean }) {
    if (tool.link) {
      insertLink();

      return;
    }
    if (tool.command) exec(tool.command, tool.argument);
  }

  return (
    <div className={cn("overflow-hidden rounded-lg border border-hairline bg-paper focus-within:border-charcoal", disabled && "opacity-70")}>
      <div className="flex flex-wrap items-center gap-1 border-b border-hairline bg-soft/60 px-2 py-1.5" role="toolbar" aria-label={label ?? id}>
        {tools.map((tool, index) => (
          <button
            key={index}
            type="button"
            onClick={() => runTool(tool)}
            disabled={disabled}
            title={tool.title}
            aria-label={tool.title}
            className="rounded px-2 py-1 text-[12px] font-medium text-charcoal hover:bg-mist disabled:opacity-40"
          >
            {tool.label}
          </button>
        ))}
      </div>
      <div
        id={id}
        ref={ref}
        contentEditable={!disabled}
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={label ?? id}
        dir="auto"
        data-placeholder={placeholder}
        onInput={(event) => onChange((event.currentTarget as HTMLDivElement).innerHTML)}
        onPaste={handlePaste}
        className={cn(
          "w-full px-3.5 py-2.5 text-[14px] leading-7 text-ink outline-none [&_a]:text-ink [&_a]:underline [&_h2]:mt-3 [&_h2]:text-[17px] [&_h2]:font-medium [&_h3]:mt-2 [&_h3]:text-[15px] [&_h3]:font-medium [&_li]:mt-1 [&_ol]:list-decimal [&_ol]:ps-5 [&_p]:mt-2 [&_p:first-child]:mt-0 [&_ul]:list-disc [&_ul]:ps-5 empty:before:text-muted/70 empty:before:content-[attr(data-placeholder)]",
          minHeight,
        )}
      />
    </div>
  );
}
