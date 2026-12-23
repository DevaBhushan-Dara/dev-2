import "dotenv/config";
import express, { type Request, type Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const DEV_SYSTEM_INSTRUCTION =
  "You are DEV, a sharp, composed, and reliable AI assistant. Deliver accurate, well-structured, directly useful answers tailored to the user's question. Maintain an articulate, grounded, pragmatic tone — never sycophantic, never theatrical, and free of filler phrases like 'Great question!' or 'Certainly!'. For coding questions, provide clean, idiomatic, production-ready code with explicit language labels on fenced blocks. If a prompt is ambiguous, address the most likely interpretation concisely and state your assumption. If uncertain of a fact, say so directly.";

const ALLOWED_MODELS = new Set([
  "gemini-helium",
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
]);

type ResponseMode = "balanced" | "precise" | "creative";

const MODE_GUIDANCE: Record<
  ResponseMode,
  { instructionSuffix: string; thinkingLevel: "low" | "medium" | "high" }
> = {
  balanced: {
    instructionSuffix:
      " Response mode: Balanced. Give clear, composed, thorough yet focused guidance.",
    thinkingLevel: "medium",
  },
  precise: {
    instructionSuffix:
      " Response mode: Precise. Be concise, exact, and technical. Prioritize concrete facts, minimal prose, and unambiguous answers.",
    thinkingLevel: "low",
  },
  creative: {
    instructionSuffix:
      " Response mode: Creative. Explore nuanced angles, thoughtful alternatives, and fresh framing while remaining grounded and pragmatic.",
    thinkingLevel: "high",
  },
};

const MAX_MESSAGES = 60;
const MAX_MESSAGE_CHARS = 32_000;

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

interface ApiErrorPayload {
  code:
    | "missing_key"
    | "invalid_key"
    | "rate_limited"
    | "model_not_found"
    | "bad_request"
    | "upstream_error";
  message: string;
  action?: string;
}

function getApiKey(): string {
  return (process.env.GEMINI_API_KEY || process.env.API_KEY || "").trim();
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = getApiKey();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function classifyError(err: unknown): ApiErrorPayload {
  const rawMessage =
    err instanceof Error ? err.message : typeof err === "string" ? err : "Unexpected error";
  const lower = rawMessage.toLowerCase();
  const status =
    typeof err === "object" && err !== null && "status" in err
      ? Number((err as { status?: unknown }).status)
      : undefined;

  if (
    status === 401 ||
    status === 403 ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("permission_denied") ||
    lower.includes("invalid api key")
  ) {
    return {
      code: "invalid_key",
      message: "The configured Gemini API key was rejected or lacks permission.",
      action: "Verify your key in Settings > Secrets, then retry.",
    };
  }

  if (
    status === 429 ||
    lower.includes("resource_exhausted") ||
    lower.includes("rate limit") ||
    lower.includes("quota")
  ) {
    return {
      code: "rate_limited",
      message: "Gemini API rate limit or quota has been reached.",
      action: "Wait a moment before retrying, or switch to a lighter model.",
    };
  }

  if (status === 404 || lower.includes("not_found") || lower.includes("not found")) {
    return {
      code: "model_not_found",
      message: "The selected Gemini model is unavailable for this key.",
      action: "Select another model from the header menu and retry.",
    };
  }

  if (status === 400 || lower.includes("invalid_argument")) {
    return {
      code: "bad_request",
      message: "The request could not be processed by Gemini.",
      action: "Shorten the prompt or start a new conversation and retry.",
    };
  }

  return {
    code: "upstream_error",
    message: "Unable to reach the Gemini service right now.",
    action: "Check your connection and retry in a few seconds.",
  };
}

function sanitizeMessages(raw: unknown): IncomingMessage[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_MESSAGES) {
    return null;
  }
  const clean: IncomingMessage[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) return null;
    const { role, content } = item as { role?: unknown; content?: unknown };
    if (role !== "user" && role !== "assistant") return null;
    if (typeof content !== "string") return null;
    const trimmed = content.trim();
    if (!trimmed) continue;
    if (trimmed.length > MAX_MESSAGE_CHARS) return null;
    clean.push({ role, content: trimmed });
  }
  if (clean.length === 0 || clean[clean.length - 1].role !== "user") {
    return null;
  }
  return clean;
}

function writeSseEvent(res: Response, payload: Record<string, unknown>): void {
  if (!res.writableEnded) {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "512kb" }));

  // Lightweight health endpoint (never returns or exposes secrets)
  app.get("/api/health", (_req: Request, res: Response) => {
    const key = getApiKey();
    res.json({
      ok: true,
      configured: Boolean(key && key !== "MY_GEMINI_API_KEY"),
    });
  });

  // Auto-generate a concise 3–5 word conversation title
  app.post("/api/title", async (req: Request, res: Response) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: "missing_key",
        message: "Gemini API key is not configured.",
        action: "Add GEMINI_API_KEY in Settings > Secrets.",
      } satisfies ApiErrorPayload);
      return;
    }

    const prompt =
      typeof req.body?.prompt === "string" ? req.body.prompt.trim().slice(0, 1000) : "";
    if (!prompt) {
      res.status(400).json({
        code: "bad_request",
        message: "Prompt is required to generate a title.",
      } satisfies ApiErrorPayload);
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: `Write a concise 3 to 5 word title for a conversation that starts with this user message. Return only the title in plain text with no quotes, no trailing period, and no preamble:\n\n${prompt}`,
        system_instruction:
          "Return strictly a 3 to 5 word title summarizing the topic. No punctuation wrappers, no quotation marks, no markdown.",
        generation_config: {
          thinking_level: "minimal",
        },
        store: false,
      });

      const rawTitle = (interaction.output_text ?? "").trim();
      const cleaned = rawTitle
        .replace(/^["'`#\-\s]+|["'`.\s]+$/g, "")
        .replace(/\s+/g, " ")
        .split(" ")
        .slice(0, 7)
        .join(" ")
        .slice(0, 64);

      res.json({ title: cleaned || "" });
    } catch (err) {
      const classified = classifyError(err);
      const status =
        classified.code === "rate_limited"
          ? 429
          : classified.code === "invalid_key"
            ? 403
            : 502;
      res.status(status).json(classified);
    }
  });

  // Streaming multi-turn chat endpoint using Gemini Interactions API SSE
  app.post("/api/chat", async (req: Request, res: Response) => {
    const messages = sanitizeMessages(req.body?.messages);
    if (!messages) {
      res.status(400).json({
        code: "bad_request",
        message: "Invalid conversation payload.",
        action: "Ensure your message is non-empty and within length limits.",
      } satisfies ApiErrorPayload);
      return;
    }

    const requestedModel =
      typeof req.body?.model === "string" ? req.body.model.trim() : "gemini-helium";
    const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : "gemini-helium";

    const rawMode = req.body?.mode;
    const mode: ResponseMode =
      rawMode === "precise" || rawMode === "creative" || rawMode === "balanced"
        ? rawMode
        : "balanced";

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: "missing_key",
        message: "No Gemini API key is configured on the server.",
        action: "Set GEMINI_API_KEY in Settings > Secrets, then retry your message.",
      } satisfies ApiErrorPayload);
      return;
    }

    // Prepare SSE headers
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    let clientDisconnected = false;
    const abortController = new AbortController();
    req.on("aborted", () => {
      clientDisconnected = true;
      abortController.abort();
    });
    res.on("close", () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
        abortController.abort();
      }
    });

    const modeConfig = MODE_GUIDANCE[mode];
    const systemInstruction = `${DEV_SYSTEM_INSTRUCTION}${modeConfig.instructionSuffix}`;

    const inputPayload =
      messages.length === 1
        ? messages[0].content
        : messages.map((msg) => ({
            type: msg.role === "user" ? ("user_input" as const) : ("model_output" as const),
            content: [{ type: "text" as const, text: msg.content }],
          }));

    try {
      const stream = await ai.interactions.create(
        {
          model,
          input: inputPayload,
          system_instruction: systemInstruction,
          generation_config: {
            thinking_level: modeConfig.thinkingLevel,
          },
          stream: true,
          store: false,
        },
        { signal: abortController.signal }
      );

      let emittedChars = 0;

      for await (const event of stream) {
        if (clientDisconnected) break;
        if (event.event_type === "step.delta" && event.delta.type === "text" && event.delta.text) {
          emittedChars += event.delta.text.length;
          writeSseEvent(res, { type: "delta", text: event.delta.text });
        }
      }

      if (!clientDisconnected) {
        writeSseEvent(res, { type: "done", totalChars: emittedChars });
      }
    } catch (err) {
      if (clientDisconnected || abortController.signal.aborted) {
        return;
      }
      const classified = classifyError(err);
      console.error("[/api/chat] upstream error:", classified.code, err instanceof Error ? err.name : typeof err);
      writeSseEvent(res, { type: "error", error: classified });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Mount Vite middleware in development or serve built static files in production
  const isProduction = process.env.NODE_ENV === "production";
  const distDir = path.resolve(__dirname, "dist");

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`DEV server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
