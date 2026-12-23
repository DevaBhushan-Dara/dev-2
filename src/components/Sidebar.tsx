import { useState, type KeyboardEvent } from "react";
import {
  Check,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { ChatThread, ThreadGroup } from "../types/chat";
import { Monogram } from "./Monogram";

interface SidebarProps {
  open: boolean;
  isMobile: boolean;
  groups: ThreadGroup[];
  activeThreadId: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onNewThread: () => void;
  onSelectThread: (id: string) => void;
  onRenameThread: (id: string, title: string) => void;
  onDeleteThread: (id: string) => void;
  onExportThread: (id: string) => void;
  onCloseMobile: () => void;
}

interface ThreadRowProps {
  thread: ChatThread;
  active: boolean;
  onSelect: () => void;
  onRename: (title: string) => void;
  onDelete: () => void;
  onExport: () => void;
}

function ThreadRow({
  thread,
  active,
  onSelect,
  onRename,
  onDelete,
  onExport,
}: ThreadRowProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(thread.title);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const commitRename = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== thread.title) {
      onRename(trimmed);
    }
    setEditing(false);
  };

  const handleEditKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitRename();
    } else if (e.key === "Escape") {
      e.stopPropagation();
      setDraft(thread.title);
      setEditing(false);
    }
  };

  if (editing) {
    return (
      <div
        className="flex items-center gap-1.5 border px-2 py-1.5"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--hairline-gold)",
          borderRadius: "var(--radius-sm)",
        }}
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleEditKey}
          onBlur={commitRename}
          autoFocus
          aria-label={`Rename conversation ${thread.title}`}
          className="dev-inline-input min-w-0 flex-1 bg-transparent text-[13px] outline-none"
          style={{ color: "var(--text-ivory)" }}
        />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={commitRename}
          aria-label="Save title"
          className="shrink-0 rounded p-1 cursor-pointer"
          style={{ color: "var(--accent-gold)" }}
        >
          <Check size={13} strokeWidth={1.75} />
        </button>
      </div>
    );
  }

  if (confirmingDelete) {
    return (
      <div
        className="flex items-center justify-between gap-2 border px-2.5 py-1.5 text-[12px]"
        style={{
          backgroundColor: "var(--surface-error)",
          borderColor: "var(--hairline-rose)",
          borderRadius: "var(--radius-sm)",
        }}
      >
        <span className="truncate" style={{ color: "var(--text-ivory)" }}>
          Delete thread?
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setConfirmingDelete(false);
              onDelete();
            }}
            aria-label={`Confirm delete ${thread.title}`}
            className="font-mono whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--accent-rose)",
              color: "var(--bg-canvas)",
            }}
          >
            Delete
          </button>
          <button
            type="button"
            onClick={() => setConfirmingDelete(false)}
            aria-label={`Cancel delete ${thread.title}`}
            className="font-mono whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] cursor-pointer"
            style={{ color: "var(--text-silver)" }}
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="group relative flex items-center gap-2 rounded px-2.5 py-2 transition-colors"
      style={{
        backgroundColor: active ? "var(--surface-hover)" : "transparent",
        border: active ? "1px solid var(--hairline)" : "1px solid transparent",
        borderRadius: "var(--radius-md)",
      }}
    >
      {active ? (
        <span
          aria-hidden="true"
          className="h-3 w-[1.5px] shrink-0"
          style={{ backgroundColor: "var(--accent-gold)" }}
        />
      ) : null}
      <button
        type="button"
        onClick={onSelect}
        className="min-w-0 flex-1 truncate text-left text-[13px] leading-snug cursor-pointer"
        style={{
          color: active ? "var(--text-ivory)" : "var(--text-silver)",
          fontWeight: active ? 500 : 400,
        }}
        title={thread.title}
      >
        {thread.title}
      </button>

      <div
        className={`flex shrink-0 items-center transition-opacity ${
          active
            ? "opacity-100"
            : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setDraft(thread.title);
            setEditing(true);
          }}
          aria-label={`Rename "${thread.title}"`}
          title="Rename"
          className="rounded p-1 transition-colors cursor-pointer"
          style={{ color: "var(--text-muted)" }}
        >
          <Pencil size={12.5} strokeWidth={1.6} />
        </button>
        {thread.messages.length > 0 ? (
          <button
            type="button"
            onClick={onExport}
            aria-label={`Export "${thread.title}" to Markdown`}
            title="Export Markdown"
            className="rounded p-1 transition-colors cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <Download size={12.5} strokeWidth={1.6} />
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setConfirmingDelete(true)}
          aria-label={`Delete "${thread.title}"`}
          title="Delete"
          className="rounded p-1 transition-colors cursor-pointer"
          style={{ color: "var(--text-muted)" }}
        >
          <Trash2 size={12.5} strokeWidth={1.6} />
        </button>
      </div>
    </div>
  );
}

export function Sidebar({
  open,
  isMobile,
  groups,
  activeThreadId,
  searchQuery,
  onSearchChange,
  onNewThread,
  onSelectThread,
  onRenameThread,
  onDeleteThread,
  onExportThread,
  onCloseMobile,
}: SidebarProps) {
  if (!open) {
    return null;
  }

  const sidebarContent = (
    <aside
      aria-label="Conversations"
      className="flex h-full flex-col border-r"
      style={{
        width: "var(--sidebar-width)",
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--hairline)",
      }}
    >
      {/* Brand row */}
      <div
        className="flex items-center justify-between border-b px-4"
        style={{ height: "var(--header-height)", borderColor: "var(--hairline)" }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Monogram size="sm" />
          <span
            className="font-display text-[22px] font-medium tracking-[0.06em] whitespace-nowrap"
            style={{ color: "var(--text-ivory)" }}
          >
            DEV
          </span>
        </div>

        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="flex h-9 w-9 items-center justify-center rounded border cursor-pointer"
            style={{
              borderColor: "var(--hairline)",
              color: "var(--text-silver)",
            }}
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        ) : null}
      </div>

      {/* Primary action + Search */}
      <div className="flex flex-col gap-3 p-3 border-b" style={{ borderColor: "var(--hairline)" }}>
        <button
          type="button"
          onClick={() => {
            onNewThread();
            if (isMobile) onCloseMobile();
          }}
          className="flex h-10 w-full items-center justify-between border px-3 text-[13px] font-medium transition-colors cursor-pointer hover:border-[rgba(192,192,192,0.38)]"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--hairline-strong)",
            color: "var(--text-ivory)",
            borderRadius: "var(--radius-md)",
          }}
        >
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <Plus size={14} strokeWidth={1.75} style={{ color: "var(--accent-gold)" }} />
            <span>New conversation</span>
          </span>
          <span
            className="font-mono text-[10.5px] whitespace-nowrap shrink-0"
            style={{ color: "var(--text-faint)" }}
          >
            ⌘K
          </span>
        </button>

        <div
          className="dev-composer-form flex h-9 items-center gap-2 rounded border px-2.5 transition-colors"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--hairline)",
            borderRadius: "var(--radius-md)",
          }}
        >
          <Search
            size={14}
            strokeWidth={1.6}
            className="shrink-0"
            style={{ color: "var(--text-faint)" }}
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter threads"
            aria-label="Filter conversations"
            className="dev-inline-input min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-[rgba(192,192,192,0.45)]"
            style={{ color: "var(--text-ivory)" }}
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear filter"
              className="shrink-0 p-0.5 cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <X size={12.5} />
            </button>
          ) : null}
        </div>
      </div>

      {/* Grouped thread list */}
      <nav
        aria-label="Conversation history"
        className="flex-1 overflow-y-auto px-2.5 py-3"
      >
        {groups.length === 0 ? (
          <p
            className="px-2 py-6 text-center text-[12.5px]"
            style={{ color: "var(--text-faint)" }}
          >
            {searchQuery.trim()
              ? "No conversations match that filter."
              : "No saved conversations yet."}
          </p>
        ) : (
          <div className="flex flex-col gap-5">
            {groups.map((group) => (
              <section key={group.label} aria-label={group.label}>
                <h2
                  className="font-mono mb-1.5 px-2.5 text-[10.5px] font-medium tracking-[0.04em]"
                  style={{ color: "var(--text-faint)" }}
                >
                  {group.label}
                </h2>
                <div className="flex flex-col gap-0.5">
                  {group.threads.map((thread) => (
                    <ThreadRow
                      key={thread.id}
                      thread={thread}
                      active={thread.id === activeThreadId}
                      onSelect={() => {
                        onSelectThread(thread.id);
                        if (isMobile) onCloseMobile();
                      }}
                      onRename={(title) => onRenameThread(thread.id, title)}
                      onDelete={() => onDeleteThread(thread.id)}
                      onExport={() => onExportThread(thread.id)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </nav>

      {/* Subtle footer metadata */}
      <div
        className="border-t px-4 py-3 text-[11px] font-mono"
        style={{ borderColor: "var(--hairline)", color: "var(--text-faint)" }}
      >
        <span>Local storage</span>
        <span aria-hidden="true"> · </span>
        <span>Private session</span>
      </div>
    </aside>
  );

  if (isMobile) {
    return (
      <div className="fixed inset-0 z-40 flex">
        <div
          className="fixed inset-0"
          style={{ backgroundColor: "var(--surface-backdrop)" }}
          onClick={onCloseMobile}
          aria-hidden="true"
        />
        <div className="relative z-50 h-full">{sidebarContent}</div>
      </div>
    );
  }

  return <div className="h-full shrink-0">{sidebarContent}</div>;
}
