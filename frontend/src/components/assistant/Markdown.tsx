"use client";

import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/cn";

/**
 * Safe Markdown for AI output: raw HTML is never rendered, links open in a new tab with
 * noopener, and unsafe URL schemes are stripped by react-markdown's default URL transform.
 */
const components: Components = {
  h1: ({ children }) => <h3 className="mb-2 mt-4 text-lg font-bold text-ink first:mt-0">{children}</h3>,
  h2: ({ children }) => <h3 className="mb-2 mt-4 text-[17px] font-bold text-ink first:mt-0">{children}</h3>,
  h3: ({ children }) => <h4 className="mb-1.5 mt-3 text-[15.5px] font-bold text-ink first:mt-0">{children}</h4>,
  h4: ({ children }) => <h4 className="mb-1.5 mt-3 text-[15px] font-bold text-ink first:mt-0">{children}</h4>,
  p: ({ children }) => <p className="my-2 leading-7 first:mt-0 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="my-2 list-disc space-y-1 ps-6 marker:text-violet">{children}</ul>,
  ol: ({ children }) => <ol className="my-2 list-decimal space-y-1 ps-6 marker:font-semibold marker:text-violet-deep">{children}</ol>,
  li: ({ children }) => <li className="leading-7">{children}</li>,
  strong: ({ children }) => <strong className="font-bold text-ink">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  hr: () => <hr className="my-4 border-hairline" />,
  blockquote: ({ children }) => (
    <blockquote className="my-3 rounded-2xl border-s-4 border-violet bg-paper/70 px-4 py-2 text-charcoal/90">{children}</blockquote>
  ),
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-violet-deep underline underline-offset-2">
      {children}
    </a>
  ),
  code: ({ className, children }) => {
    const block = typeof className === "string" && className.includes("language-");
    return block ? (
      <code className="block overflow-x-auto whitespace-pre text-[13px] leading-6 text-ink" dir="ltr">
        {children}
      </code>
    ) : (
      <code className="rounded-md bg-paper px-1.5 py-0.5 text-[0.88em] text-violet-deep" dir="ltr">
        {children}
      </code>
    );
  },
  pre: ({ children }) => <pre className="my-3 overflow-x-auto rounded-2xl bg-paper p-4">{children}</pre>,
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto rounded-2xl border border-hairline bg-paper">
      <table className="w-full min-w-[20rem] border-collapse text-[13.5px]">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border-b border-hairline bg-lilac px-3 py-2 text-start font-bold text-ink">{children}</th>,
  td: ({ children }) => <td className="border-b border-hairline/70 px-3 py-2 align-top">{children}</td>,
};

export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("text-[14.5px] text-charcoal", className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components} skipHtml>
        {children}
      </ReactMarkdown>
    </div>
  );
}
