import type {
  ChatMessage,
  ChatThread,
  DateGroupLabel,
  GeminiModelId,
  ResponseMode,
  ThreadGroup,
} from "../types/chat";

export const STORAGE_KEY = "dev_assistant_threads_v1";
export const SIDEBAR_STORAGE_KEY = "dev_assistant_sidebar_open_v1";

const VALID_MODELS = new Set<GeminiModelId>([
  "gemini-helium",
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
]);

const VALID_MODES = new Set<ResponseMode>(["balanced", "precise", "creative"]);

export function createId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${random}`;
}

export function createThread(
  model: GeminiModelId = "gemini-helium",
  mode: ResponseMode = "balanced",
  now: number = Date.now()
): ChatThread {
  return {
    id: createId("th"),
    title: "New conversation",
    titleGenerated: false,
    createdAt: now,
    updatedAt: now,
    model,
    mode,
    messages: [],
  };
}

/**
 * Generates an immediate fallback 3–5 word title from the first prompt
 * before (or if) the AI title call completes.
 */
export function deriveFallbackTitle(prompt: string): string {
  const cleaned = prompt
    .replace(/[`*_#>\[\]()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "New conversation";
  const words = cleaned.split(" ").slice(0, 5);
  const title = words.join(" ").replace(/[.,;:!?]+$/, "");
  return title.length > 52 ? `${title.slice(0, 52).trim()}…` : title;
}

function startOfLocalDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function getDateGroupLabel(timestamp: number, now: number = Date.now()): DateGroupLabel {
  const todayStart = startOfLocalDay(now);
  const dayMs = 24 * 60 * 60 * 1000;
  if (timestamp >= todayStart) return "Today";
  if (timestamp >= todayStart - dayMs) return "Yesterday";
  if (timestamp >= todayStart - 7 * dayMs) return "Previous 7 Days";
  return "Earlier";
}

export function groupThreadsByDate(
  threads: ChatThread[],
  now: number = Date.now()
): ThreadGroup[] {
  const sorted = [...threads].sort((a, b) => b.updatedAt - a.updatedAt);
  const buckets: Record<DateGroupLabel, ChatThread[]> = {
    Today: [],
    Yesterday: [],
    "Previous 7 Days": [],
    Earlier: [],
  };

  for (const thread of sorted) {
    const label = getDateGroupLabel(thread.updatedAt, now);
    buckets[label].push(thread);
  }

  const order: DateGroupLabel[] = [
    "Today",
    "Yesterday",
    "Previous 7 Days",
    "Earlier",
  ];
  return order
    .filter((label) => buckets[label].length > 0)
    .map((label) => ({ label, threads: buckets[label] }));
}

export function filterThreads(threads: ChatThread[], query: string): ChatThread[] {
  const q = query.trim().toLowerCase();
  if (!q) return threads;
  return threads.filter((thread) => {
    if (thread.title.toLowerCase().includes(q)) return true;
    return thread.messages.some((m) => m.content.toLowerCase().includes(q));
  });
}

export function exportThreadToMarkdown(thread: ChatThread): string {
  const exportedDate = new Date(thread.updatedAt).toISOString().slice(0, 10);
  const lines: string[] = [
    `# ${thread.title}`,
    "",
    `- **Model:** ${thread.model}`,
    `- **Mode:** ${thread.mode}`,
    `- **Updated:** ${exportedDate}`,
    "",
    "---",
    "",
  ];

  for (const msg of thread.messages) {
    const heading = msg.role === "user" ? "User" : "DEV";
    const time = new Date(msg.createdAt).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    lines.push(`## ${heading} · ${time}`);
    lines.push("");
    if (msg.content.trim()) {
      lines.push(msg.content.trim());
    } else if (msg.error) {
      lines.push(`> Error: ${msg.error.message}`);
    }
    if (msg.stopped) {
      lines.push("", "_Generation stopped._");
    }
    lines.push("", "---", "");
  }

  return lines.join("\n").trim() + "\n";
}

export function safeFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${slug || "dev-conversation"}.md`;
}

export function formatShortTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Safely validates and hydrates thread records from localStorage JSON.
 */
export function parseStoredThreads(raw: string | null): ChatThread[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: ChatThread[] = [];
    for (const item of parsed) {
      if (typeof item !== "object" || item === null) continue;
      if (typeof item.id !== "string" || typeof item.title !== "string") continue;
      if (!Array.isArray(item.messages)) continue;

      const messages: ChatMessage[] = [];
      for (const m of item.messages) {
        if (typeof m !== "object" || m === null) continue;
        if (typeof m.id !== "string" || (m.role !== "user" && m.role !== "assistant")) {
          continue;
        }
        if (typeof m.content !== "string") continue;
        messages.push({
          id: m.id,
          role: m.role,
          content: m.content,
          createdAt: typeof m.createdAt === "number" ? m.createdAt : Date.now(),
          model: VALID_MODELS.has(m.model) ? m.model : undefined,
          mode: VALID_MODES.has(m.mode) ? m.mode : undefined,
          stopped: Boolean(m.stopped),
          error:
            m.error && typeof m.error.message === "string"
              ? {
                  code: m.error.code || "upstream_error",
                  message: m.error.message,
                  action: typeof m.error.action === "string" ? m.error.action : undefined,
                }
              : undefined,
        });
      }

      const createdAt = typeof item.createdAt === "number" ? item.createdAt : Date.now();
      const updatedAt = typeof item.updatedAt === "number" ? item.updatedAt : createdAt;

      result.push({
        id: item.id,
        title: item.title.trim() || "New conversation",
        titleGenerated: Boolean(item.titleGenerated),
        createdAt,
        updatedAt,
        model: VALID_MODELS.has(item.model) ? item.model : "gemini-helium",
        mode: VALID_MODES.has(item.mode) ? item.mode : "balanced",
        messages,
      });
    }
    return result;
  } catch {
    return [];
  }
}
