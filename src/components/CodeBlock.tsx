import { useCallback, useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import { tokenizeCode, type SyntaxTokenKind } from "../utils/markdown";

interface CodeBlockProps {
  language: string;
  code: string;
  streaming?: boolean;
}

const TOKEN_CLASS: Record<SyntaxTokenKind, string> = {
  plain: "",
  keyword: "tok-keyword",
  string: "tok-string",
  comment: "tok-comment",
  number: "tok-number",
  type: "tok-type",
  fn: "tok-fn",
  punct: "tok-punct",
};

export function CodeBlock({ language, code, streaming }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const tokens = useMemo(() => tokenizeCode(code, language), [code, language]);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback copy via temporary textarea
      const ta = document.createElement("textarea");
      ta.value = code;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } finally {
        ta.remove();
      }
    }
  }, [code]);

  const label = language.trim() || "text";

  return (
    <div
      className="my-5 overflow-hidden border"
      style={{
        backgroundColor: "var(--bg-canvas)",
        borderColor: "var(--hairline)",
        borderRadius: "var(--radius-md)",
      }}
    >
      <div
        className="flex items-center justify-between border-b px-3.5 py-2"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--hairline)",
        }}
      >
        <span
          className="font-mono text-[11px] tracking-[0.04em] lowercase"
          style={{ color: "var(--text-silver)" }}
        >
          {label}
        </span>

        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copy ${label} code`}
          className="font-mono inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded px-2 py-1 text-[11px] transition-colors cursor-pointer"
          style={{
            color: copied ? "var(--accent-gold)" : "var(--text-silver)",
            backgroundColor: copied ? "var(--surface-active)" : "transparent",
          }}
        >
          {copied ? <Check size={13} strokeWidth={1.75} /> : <Copy size={13} strokeWidth={1.6} />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>

      <pre
        className="font-mono m-0 overflow-x-auto p-4 text-[13px] leading-[1.6]"
        style={{ color: "var(--text-ivory)" }}
      >
        <code>
          {tokens.map((tok, idx) => {
            const cls = TOKEN_CLASS[tok.kind];
            if (!cls) return <span key={idx}>{tok.value}</span>;
            return (
              <span key={idx} className={cls}>
                {tok.value}
              </span>
            );
          })}
          {streaming ? <span className="dev-stream-cursor" aria-hidden="true" /> : null}
        </code>
      </pre>
    </div>
  );
}
