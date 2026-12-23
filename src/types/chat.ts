export type MessageRole = "user" | "assistant";

export type ResponseMode = "balanced" | "precise" | "creative";

export type GeminiModelId =
  | "gemini-helium"
  | "gemini-4-hydrogen"
  | "gemini-3.5-flash-lite";

export interface ModelOption {
  id: GeminiModelId;
  label: string;
  shortLabel: string;
  detail: string;
}

export const MODEL_OPTIONS: readonly ModelOption[] = [
  {
    id: "gemini-helium",
    label: "Gemini Helium",
    shortLabel: "Helium",
    detail: "Fast, capable general reasoning",
  },
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    shortLabel: "Hydrogen",
    detail: "Balanced depth and speed",
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash Lite",
    shortLabel: "Flash Lite",
    detail: "Lightweight, minimal latency",
  },
] as const;

export interface ModeOption {
  id: ResponseMode;
  label: string;
  temperatureLabel: string;
  description: string;
}

export const MODE_OPTIONS: readonly ModeOption[] = [
  {
    id: "balanced",
    label: "Balanced",
    temperatureLabel: "0.7",
    description: "Clear, composed, and pragmatic",
  },
  {
    id: "precise",
    label: "Precise",
    temperatureLabel: "0.2",
    description: "Concise, exact, and technical",
  },
  {
    id: "creative",
    label: "Creative",
    temperatureLabel: "1.0",
    description: "Exploratory and nuanced",
  },
] as const;

export interface ChatError {
  code:
    | "missing_key"
    | "invalid_key"
    | "rate_limited"
    | "model_not_found"
    | "bad_request"
    | "upstream_error"
    | "network_error";
  message: string;
  action?: string;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: number;
  model?: GeminiModelId;
  mode?: ResponseMode;
  stopped?: boolean;
  error?: ChatError;
}

export interface ChatThread {
  id: string;
  title: string;
  titleGenerated: boolean;
  createdAt: number;
  updatedAt: number;
  model: GeminiModelId;
  mode: ResponseMode;
  messages: ChatMessage[];
}

export type DateGroupLabel =
  | "Today"
  | "Yesterday"
  | "Previous 7 Days"
  | "Earlier";

export interface ThreadGroup {
  label: DateGroupLabel;
  threads: ChatThread[];
}

export const STARTER_PROMPTS: readonly { title: string; preview: string; prompt: string }[] = [
  {
    title: "System design critique",
    preview: "Token bucket rate limiter in TypeScript with typed edge cases.",
    prompt:
      "Design a clean rate limiter in TypeScript using the token bucket algorithm. Include typed interfaces and edge-case handling.",
  },
  {
    title: "Compare an architecture",
    preview: "SSE versus WebSockets for streaming model output, in a table.",
    prompt:
      "Compare server-sent events versus WebSockets for streaming LLM responses. Present the trade-offs in a concise table.",
  },
  {
    title: "Debug a race condition",
    preview: "Why async React effects return stale data and how to fix it.",
    prompt:
      "Why does an async React effect sometimes overwrite newer search results with stale ones, and what is the cleanest fix?",
  },
  {
    title: "Draft technical docs",
    preview: "Crisp README and API template for a CSV-to-JSON CLI tool.",
    prompt:
      "Write a crisp README overview and API reference template for a CLI tool that converts CSV files to normalized JSON.",
  },
] as const;
