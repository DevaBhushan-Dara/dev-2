import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowUp, Square } from "lucide-react";

interface ComposerProps {
  isStreaming: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  focusToken?: number;
}

export function Composer({ isStreaming, onSend, onStop, focusToken }: ComposerProps) {
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const resizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(Math.max(el.scrollHeight, 48), 200);
    el.style.height = `${nextHeight}px`;
  }, []);

  useEffect(() => {
    resizeTextarea();
  }, [value, resizeTextarea]);

  useEffect(() => {
    if (focusToken !== undefined) {
      textareaRef.current?.focus();
    }
  }, [focusToken]);

  const handleSubmit = useCallback(() => {
    const trimmed = value.trim();
    if (!trimmed || isStreaming) return;
    onSend(trimmed);
    setValue("");
    window.requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.style.height = "48px";
        textareaRef.current.focus();
      }
    });
  }, [isStreaming, onSend, value]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const canSend = value.trim().length > 0 && !isStreaming;

  return (
    <div
      className="shrink-0 px-4 pb-4 pt-2 sm:px-6 sm:pb-5"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <div className="mx-auto w-full" style={{ maxWidth: "var(--reading-width)" }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
          className="dev-composer-form flex items-end gap-2.5 border p-2 transition-colors"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--hairline-strong)",
            borderRadius: "var(--radius-lg)",
          }}
        >
          <label htmlFor="dev-prompt-input" className="sr-only">
            Message DEV
          </label>
          <textarea
            id="dev-prompt-input"
            ref={textareaRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            placeholder="Ask DEV anything..."
            className="dev-composer-textarea min-h-[40px] max-h-[200px] flex-1 resize-none bg-transparent px-2.5 py-2 text-[15px] leading-[1.55] outline-none placeholder:text-[rgba(192,192,192,0.45)]"
            style={{ color: "var(--text-ivory)" }}
          />

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop generating"
              title="Stop (Esc)"
              className="flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded border px-3 text-[12px] font-mono font-medium transition-colors cursor-pointer"
              style={{
                backgroundColor: "var(--surface-error)",
                borderColor: "var(--accent-rose)",
                color: "var(--accent-rose)",
                borderRadius: "var(--radius-md)",
              }}
            >
              <Square size={12} fill="currentColor" strokeWidth={0} />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!canSend}
              aria-label="Send message"
              title="Send (Enter)"
              className="flex h-10 w-10 shrink-0 items-center justify-center border transition-colors cursor-pointer disabled:cursor-not-allowed"
              style={{
                backgroundColor: canSend ? "var(--accent-gold)" : "var(--bg-canvas)",
                borderColor: canSend ? "var(--accent-gold)" : "var(--hairline)",
                color: canSend ? "var(--bg-canvas)" : "var(--text-faint)",
                borderRadius: "var(--radius-md)",
              }}
            >
              <ArrowUp size={17} strokeWidth={2} />
            </button>
          )}
        </form>

        <p
          className="font-mono m-0 mt-2 hidden text-center text-[11px] sm:block"
          style={{ color: "var(--text-faint)" }}
        >
          <span>Enter send</span>
          <span aria-hidden="true"> · </span>
          <span>Shift+Enter newline</span>
          <span aria-hidden="true"> · </span>
          <span>Ctrl/Cmd+K new</span>
          <span aria-hidden="true"> · </span>
          <span>Ctrl/Cmd+B sidebar</span>
          <span aria-hidden="true"> · </span>
          <span>Esc stop</span>
        </p>
      </div>
    </div>
  );
}
