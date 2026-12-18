import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Renders rich text that the backend has already sanitised with an allowlist.
 * `dir="auto"` keeps authored clinical content readable in any language.
 */
export function RichText({ html, className, as: Tag = "div" }: { html: string | null | undefined; className?: string; as?: "div" | "span" }) {
  if (!html || html.trim() === "") return null;
  const content = (
    <div
      dir="auto"
      className={cn(
        "text-[14px] leading-7 text-charcoal/85 [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-4 [&_blockquote]:border-s-2 [&_blockquote]:border-hairline [&_blockquote]:ps-4 [&_blockquote]:text-charcoal/70 [&_h2]:mt-5 [&_h2]:text-[17px] [&_h2]:font-medium [&_h2]:text-ink [&_h3]:mt-4 [&_h3]:text-[15px] [&_h3]:font-medium [&_h3]:text-ink [&_h4]:mt-3 [&_h4]:text-[14px] [&_h4]:font-medium [&_li]:mt-1 [&_ol]:mt-2 [&_ol]:list-decimal [&_ol]:ps-5 [&_p]:mt-3 [&_p:first-child]:mt-0 [&_pre]:mt-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-soft [&_pre]:p-3 [&_code]:rounded [&_code]:bg-soft [&_code]:px-1 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:ps-5",
        className,
      )}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
  return Tag === "span" ? <span>{content}</span> : content;
}

export function CaseSection({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} aria-label={title} className="border-t border-hairline pt-6 first:border-t-0 first:pt-0">
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}
