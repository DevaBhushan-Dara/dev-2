import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, Check, Copy, RotateCcw } from "lucide-react";
import {
  MODEL_OPTIONS,
  STARTER_PROMPTS,
  type ChatMessage,
} from "../types/chat";
import { formatShortTime } from "../utils/threads";
import { ErrorBanner } from "./ErrorBanner";
import { MarkdownContent } from "./MarkdownContent";
import { Monogram } from "./Monogram";

interface MessageListProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  streamingMessageId: string | null;
  serverConfigured: boolean | null;
  onSelectStarter: (prompt: string) => void;
  onRegenerate: () => void;
}

function CopyMessageButton({ content, roleLabel }: { content: string; roleLabel: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    if (!content.trim()) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = content;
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
  }, [content]);

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={`Copy ${roleLabel} message`}
      className="font-mono inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded px-2 py-1 text-[11px] transition-colors cursor-pointer"
      style={{
        color: copied ? "var(--accent-gold)" : "var(--text-faint)",
        backgroundColor: copied ? "var(--surface-active)" : "transparent",
      }}
    >
      {copied ? <Check size={12} strokeWidth={1.75} /> : <Copy size={12} strokeWidth={1.6} />}
      <span>{copied ? "Copied" : "Copy"}</span>
    </button>
  );
}

export function MessageList({
  messages,
  isStreaming,
  streamingMessageId,
  serverConfigured,
  onSelectStarter,
  onRegenerate,
}: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);
  const [showScrollButton, setShowScrollButton] = useState(false);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distance < 96;
    stickToBottomRef.current = nearBottom;
    setShowScrollButton(!nearBottom);
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottomRef.current = true;
    setShowScrollButton(false);
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  // Auto-scroll when new content arrives only if user hasn't scrolled up
  useEffect(() => {
    if (stickToBottomRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isStreaming]);

  // Reset stick-to-bottom when a thread is cleared or replaced
  useEffect(() => {
    if (messages.length <= 2) {
      stickToBottomRef.current = true;
      setShowScrollButton(false);
    }
  }, [messages.length]);

  const lastAssistantIdx = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "assistant") return i;
    }
    return -1;
  })();

  if (messages.length === 0) {
    return (
      <div
        ref={scrollRef}
        className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-5 py-10"
        data-testid="empty-state"
      >
        <div
          className="flex w-full flex-col items-center"
          style={{ maxWidth: "var(--reading-width)" }}
        >
          <Monogram size="lg" />

          <h1
            className="font-display mt-6 text-center text-[clamp(2rem,4vw,2.75rem)] font-medium leading-[1.15] tracking-[0.01em]"
            style={{ color: "var(--text-ivory)", textWrap: "balance" }}
          >
            What are we working on?
          </h1>

          <p
            className="mt-2.5 text-center text-[14px]"
            style={{ color: "var(--text-muted)", maxWidth: "46ch" }}
          >
            Direct answers, clean production code, and structured analysis.
          </p>

          {serverConfigured === false ? (
            <div className="mt-6 w-full max-w-[560px]">
              <ErrorBanner
                error={{
                  code: "missing_key",
                  message: "Gemini API key is not configured on the server.",
                  action: "Add GEMINI_API_KEY in Settings > Secrets to start generating replies.",
                }}
              />
            </div>
          ) : null}

          <div className="mt-12 grid w-full grid-cols-1 gap-3.5 sm:grid-cols-2">
            {STARTER_PROMPTS.map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={() => onSelectStarter(item.prompt)}
                className="flex flex-col items-start gap-2 border p-5 text-left transition-colors cursor-pointer hover:border-[rgba(192,192,192,0.34)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--hairline)",
                  borderRadius: "var(--radius-md)",
                }}
              >
                <span
                  className="text-[13.5px] font-medium"
                  style={{ color: "var(--text-ivory)" }}
                >
                  {item.title}
                </span>
                <span
                  className="text-[12.5px] leading-relaxed"
                  style={{ color: "var(--text-muted)" }}
                >
                  {item.preview}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex-1 overflow-hidden">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        data-testid="message-list"
        className="h-full overflow-y-auto px-4 py-10 sm:px-6"
      >
        <div
          className="mx-auto flex w-full flex-col gap-10"
          style={{ maxWidth: "var(--reading-width)" }}
        >
          {messages.map((msg, idx) => {
            const isUser = msg.role === "user";
            const msgStreaming = isStreaming && msg.id === streamingMessageId;
            const isLatestAssistant = idx === lastAssistantIdx;
            const modelMeta = msg.model
              ? MODEL_OPTIONS.find((m) => m.id === msg.model)?.shortLabel
              : undefined;

            if (isUser) {
              return (
                <article
                  key={msg.id}
                  className="dev-enter flex flex-col gap-2"
                  aria-label="Your message"
                >
                  <div
                    className="border-y border-r px-4 py-3.5 sm:px-5"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--hairline)",
                      borderLeft: "2px solid var(--accent-rose)",
                      borderRadius: "var(--radius-md)",
                    }}
                  >
                    <p
                      className="m-0 whitespace-pre-wrap text-[15px] leading-[1.65]"
                      style={{ color: "var(--text-ivory)" }}
                    >
                      {msg.content}
                    </p>
                  </div>

                  <div className="flex items-center justify-between px-1">
                    <span
                      className="font-mono text-[11px]"
                      style={{ color: "var(--text-faint)" }}
                    >
                      <span>You</span>
                      <span aria-hidden="true"> · </span>
                      <span>{formatShortTime(msg.createdAt)}</span>
                    </span>
                    <CopyMessageButton content={msg.content} roleLabel="your" />
                  </div>
                </article>
              );
            }

            return (
              <article
                key={msg.id}
                className="dev-enter flex flex-col gap-3"
                aria-label="DEV response"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="font-display text-[17px] font-medium tracking-[0.06em]"
                    style={{ color: "var(--accent-gold)" }}
                  >
                    DEV
                  </span>
                  <span
                    className="font-mono text-[11px]"
                    style={{ color: "var(--text-faint)" }}
                  >
                    {modelMeta ? (
                      <>
                        <span>{modelMeta}</span>
                        <span aria-hidden="true"> · </span>
                      </>
                    ) : null}
                    {msg.mode ? (
                      <>
                        <span className="capitalize">{msg.mode}</span>
                        <span aria-hidden="true"> · </span>
                      </>
                    ) : null}
                    <span>{formatShortTime(msg.createdAt)}</span>
                  </span>
                </div>

                {msg.content || msgStreaming ? (
                  <MarkdownContent content={msg.content} isStreaming={msgStreaming} />
                ) : null}

                {msg.stopped ? (
                  <p
                    className="font-mono m-0 text-[11.5px]"
                    style={{ color: "var(--accent-rose)" }}
                  >
                    Generation stopped.
                  </p>
                ) : null}

                {msg.error ? (
                  <ErrorBanner
                    error={msg.error}
                    onRetry={isLatestAssistant && !isStreaming ? onRegenerate : undefined}
                    retryLabel="Retry"
                  />
                ) : null}

                {!msgStreaming && (msg.content || msg.stopped) ? (
                  <div className="flex items-center gap-1 pt-0.5">
                    {msg.content ? (
                      <CopyMessageButton content={msg.content} roleLabel="DEV" />
                    ) : null}
                    {isLatestAssistant && !isStreaming ? (
                      <button
                        type="button"
                        onClick={onRegenerate}
                        aria-label="Regenerate response"
                        className="font-mono inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded px-2 py-1 text-[11px] transition-colors cursor-pointer"
                        style={{ color: "var(--text-faint)" }}
                      >
                        <RotateCcw size={12} strokeWidth={1.65} />
                        <span>Regenerate</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      </div>

      {showScrollButton ? (
        <button
          type="button"
          onClick={() => scrollToBottom("smooth")}
          aria-label="Jump to latest message"
          className="font-mono absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded border px-3 py-1.5 text-[11px] transition-colors cursor-pointer"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--hairline-strong)",
            color: "var(--text-ivory)",
            borderRadius: "var(--radius-md)",
          }}
        >
          <ArrowDown size={12.5} strokeWidth={1.8} />
          <span>Latest</span>
        </button>
      ) : null}
    </div>
  );
}
