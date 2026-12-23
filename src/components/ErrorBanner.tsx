import { AlertCircle, RotateCcw } from "lucide-react";
import type { ChatError } from "../types/chat";

interface ErrorBannerProps {
  error: ChatError;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorBanner({
  error,
  onRetry,
  retryLabel = "Retry",
}: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className="dev-enter flex items-start gap-3 border px-4 py-3 text-[13.5px]"
      style={{
        backgroundColor: "var(--surface-error)",
        borderColor: "var(--hairline-rose)",
        borderRadius: "var(--radius-md)",
      }}
    >
      <AlertCircle
        size={16}
        strokeWidth={1.75}
        className="mt-0.5 shrink-0"
        style={{ color: "var(--accent-rose)" }}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="m-0 font-medium" style={{ color: "var(--text-ivory)" }}>
          {error.message}
        </p>
        {error.action ? (
          <p className="m-0 mt-1 text-[12.5px]" style={{ color: "var(--text-silver)" }}>
            {error.action}
          </p>
        ) : null}
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="font-mono inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded border px-2.5 py-1 text-[11px] transition-colors cursor-pointer"
          style={{
            color: "var(--text-ivory)",
            borderColor: "var(--hairline-rose)",
            backgroundColor: "transparent",
          }}
        >
          <RotateCcw size={12} strokeWidth={1.75} />
          <span>{retryLabel}</span>
        </button>
      ) : null}
    </div>
  );
}
