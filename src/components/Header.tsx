import { useEffect, useState, type KeyboardEvent } from "react";
import { ChevronDown, Download, PanelLeft } from "lucide-react";
import {
  MODE_OPTIONS,
  MODEL_OPTIONS,
  type GeminiModelId,
  type ResponseMode,
} from "../types/chat";

interface HeaderProps {
  title: string;
  hasMessages: boolean;
  sidebarOpen: boolean;
  model: GeminiModelId;
  mode: ResponseMode;
  onToggleSidebar: () => void;
  onRenameTitle: (title: string) => void;
  onModelChange: (model: GeminiModelId) => void;
  onModeChange: (mode: ResponseMode) => void;
  onExport: () => void;
}

export function Header({
  title,
  hasMessages,
  sidebarOpen,
  model,
  mode,
  onToggleSidebar,
  onRenameTitle,
  onModelChange,
  onModeChange,
  onExport,
}: HeaderProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);

  useEffect(() => {
    setDraft(title);
    setEditing(false);
  }, [title]);

  const commitTitle = () => {
    const cleaned = draft.trim();
    if (cleaned && cleaned !== title) {
      onRenameTitle(cleaned);
    } else {
      setDraft(title);
    }
    setEditing(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitTitle();
    } else if (e.key === "Escape") {
      e.stopPropagation();
      setDraft(title);
      setEditing(false);
    }
  };

  return (
    <header
      className="flex shrink-0 items-center justify-between gap-3 border-b px-3 sm:px-5"
      style={{
        height: "var(--header-height)",
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--hairline)",
      }}
    >
      {/* Left: sidebar toggle + inline-editable thread title */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          aria-expanded={sidebarOpen}
          title={sidebarOpen ? "Collapse sidebar (Ctrl/Cmd+B)" : "Expand sidebar (Ctrl/Cmd+B)"}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer hover:border-[rgba(192,192,192,0.38)]"
          style={{
            borderColor: "var(--hairline)",
            color: "var(--text-silver)",
            backgroundColor: "var(--bg-canvas)",
            borderRadius: "var(--radius-sm)",
          }}
        >
          <PanelLeft size={16} strokeWidth={1.65} />
        </button>

        {editing ? (
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={handleKeyDown}
            autoFocus
            aria-label="Edit conversation title"
            className="dev-inline-input min-w-0 max-w-[320px] flex-1 rounded border bg-transparent px-2 py-1 text-[14px] font-medium outline-none"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--accent-gold)",
              color: "var(--text-ivory)",
            }}
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraft(title);
              setEditing(true);
            }}
            title="Click to rename conversation"
            className="min-w-0 truncate rounded px-1.5 py-1 text-left text-[14px] font-medium transition-colors cursor-pointer"
            style={{ color: "var(--text-ivory)" }}
          >
            {title}
          </button>
        )}
      </div>

      {/* Right: model selector, 3-way mode toggle, export */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        {/* Gemini Model Selector */}
        <div className="relative flex items-center">
          <label htmlFor="dev-model-select" className="sr-only">
            Gemini model
          </label>
          <select
            id="dev-model-select"
            value={model}
            onChange={(e) => onModelChange(e.target.value as GeminiModelId)}
            className="font-mono h-8 appearance-none rounded border bg-transparent pl-2.5 pr-7 text-[11.5px] whitespace-nowrap cursor-pointer outline-none"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--hairline)",
              color: "var(--text-silver)",
              borderRadius: "var(--radius-sm)",
            }}
          >
            {MODEL_OPTIONS.map((opt) => (
              <option
                key={opt.id}
                value={opt.id}
                style={{
                  backgroundColor: "#121826",
                  color: "#F5F0E6",
                }}
              >
                {opt.shortLabel}
              </option>
            ))}
          </select>
          <ChevronDown
            size={12.5}
            aria-hidden="true"
            className="pointer-events-none absolute right-2"
            style={{ color: "var(--text-faint)" }}
          />
        </div>

        {/* 3-way Response Mode Toggle (Balanced / Precise / Creative) */}
        <div
          role="group"
          aria-label="Response mode"
          className="hidden sm:flex items-center border p-0.5"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--hairline)",
            borderRadius: "var(--radius-sm)",
          }}
        >
          {MODE_OPTIONS.map((opt) => {
            const active = opt.id === mode;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onModeChange(opt.id)}
                aria-pressed={active}
                title={`${opt.label} (${opt.temperatureLabel}) — ${opt.description}`}
                className="font-mono h-7 whitespace-nowrap shrink-0 px-2.5 text-[11px] transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--bg-surface)" : "transparent",
                  color: active ? "var(--accent-gold)" : "var(--text-muted)",
                  border: active ? "1px solid var(--hairline)" : "1px solid transparent",
                  borderRadius: "var(--radius-sm)",
                  fontWeight: active ? 500 : 400,
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Compact mobile mode select */}
        <div className="relative flex items-center sm:hidden">
          <label htmlFor="dev-mode-select-mobile" className="sr-only">
            Response mode
          </label>
          <select
            id="dev-mode-select-mobile"
            value={mode}
            onChange={(e) => onModeChange(e.target.value as ResponseMode)}
            className="font-mono h-8 appearance-none rounded border bg-transparent pl-2 pr-6 text-[11px] whitespace-nowrap cursor-pointer outline-none"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--hairline)",
              color: "var(--accent-gold)",
              borderRadius: "var(--radius-sm)",
            }}
          >
            {MODE_OPTIONS.map((opt) => (
              <option
                key={opt.id}
                value={opt.id}
                style={{ backgroundColor: "#121826", color: "#F5F0E6" }}
              >
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown
            size={12}
            aria-hidden="true"
            className="pointer-events-none absolute right-1.5"
            style={{ color: "var(--text-faint)" }}
          />
        </div>

        {/* Export button */}
        <button
          type="button"
          onClick={onExport}
          disabled={!hasMessages}
          aria-label="Export conversation to Markdown"
          title="Export to Markdown"
          className="hidden md:flex h-8 w-8 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
          style={{
            borderColor: "var(--hairline)",
            backgroundColor: "var(--bg-canvas)",
            color: "var(--text-silver)",
            borderRadius: "var(--radius-sm)",
          }}
        >
          <Download size={14} strokeWidth={1.65} />
        </button>
      </div>
    </header>
  );
}
