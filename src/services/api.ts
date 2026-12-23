import type { ChatError, GeminiModelId, ResponseMode } from "../types/chat";

export interface StreamCallbacks {
  onDelta: (text: string) => void;
  onDone: () => void;
  onError: (error: ChatError) => void;
}

export interface ApiChatMessage {
  role: "user" | "assistant";
  content: string;
}

export async function checkServerHealth(): Promise<{ configured: boolean }> {
  try {
    const res = await fetch("/api/health");
    if (!res.ok) return { configured: false };
    const data = (await res.json()) as { configured?: boolean };
    return { configured: Boolean(data.configured) };
  } catch {
    return { configured: false };
  }
}

export async function generateThreadTitle(prompt: string): Promise<string | null> {
  try {
    const res = await fetch("/api/title", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: unknown };
    return typeof data.title === "string" && data.title.trim() ? data.title.trim() : null;
  } catch {
    return null;
  }
}

export async function streamChatCompletion(
  params: {
    messages: ApiChatMessage[];
    model: GeminiModelId;
    mode: ResponseMode;
    signal: AbortSignal;
  },
  callbacks: StreamCallbacks
): Promise<void> {
  let response: Response;
  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: params.messages,
        model: params.model,
        mode: params.mode,
      }),
      signal: params.signal,
    });
  } catch (err) {
    if (params.signal.aborted) {
      callbacks.onDone();
      return;
    }
    callbacks.onError({
      code: "network_error",
      message: "Could not connect to the DEV server.",
      action:
        err instanceof Error && err.message
          ? "Check your network connection and try again."
          : "Verify the server is running and retry.",
    });
    return;
  }

  if (!response.ok) {
    let parsedError: ChatError | null = null;
    try {
      const json = (await response.json()) as Partial<ChatError>;
      if (json && typeof json.message === "string") {
        parsedError = {
          code: json.code || "upstream_error",
          message: json.message,
          action: json.action,
        };
      }
    } catch {
      // Ignore JSON parse errors on non-JSON responses
    }
    callbacks.onError(
      parsedError ?? {
        code: response.status === 429 ? "rate_limited" : "upstream_error",
        message: `Request failed (${response.status}).`,
        action: "Please retry in a moment.",
      }
    );
    return;
  }

  const reader = response.body?.getReader();
  if (!reader) {
    callbacks.onError({
      code: "upstream_error",
      message: "The streaming response could not be opened.",
      action: "Retry your message.",
    });
    return;
  }

  const decoder = new TextDecoder();
  let buffer = "";
  let completed = false;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");

      const events = buffer.split("\n\n");
      buffer = events.pop() ?? "";

      for (const block of events) {
        const lines = block.split("\n");
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          let event: { type?: string; text?: string; error?: ChatError };
          try {
            event = JSON.parse(jsonStr);
          } catch {
            continue;
          }
          if (event.type === "delta" && typeof event.text === "string") {
            callbacks.onDelta(event.text);
          } else if (event.type === "error" && event.error) {
            completed = true;
            callbacks.onError(event.error);
            return;
          } else if (event.type === "done") {
            completed = true;
            callbacks.onDone();
            return;
          }
        }
      }
    }
    if (!completed && buffer.trim()) {
      for (const line of buffer.split("\n")) {
        if (!line.startsWith("data:")) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;
        try {
          const event = JSON.parse(jsonStr) as { type?: string; text?: string; error?: ChatError };
          if (event.type === "delta" && typeof event.text === "string") {
            callbacks.onDelta(event.text);
          } else if (event.type === "error" && event.error) {
            completed = true;
            callbacks.onError(event.error);
            return;
          } else if (event.type === "done") {
            completed = true;
            callbacks.onDone();
            return;
          }
        } catch {
          // Ignore incomplete tail chunk
        }
      }
    }
    if (!completed) {
      callbacks.onDone();
    }
  } catch {
    if (params.signal.aborted) {
      callbacks.onDone();
      return;
    }
    callbacks.onError({
      code: "network_error",
      message: "The response stream was interrupted.",
      action: "Use Regenerate to try again.",
    });
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Ignore already released lock
    }
  }
}
