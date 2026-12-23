import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  checkServerHealth,
  generateThreadTitle,
  streamChatCompletion,
} from "../services/api";
import type {
  ChatError,
  ChatMessage,
  ChatThread,
  GeminiModelId,
  ResponseMode,
} from "../types/chat";
import {
  createId,
  createThread,
  deriveFallbackTitle,
  exportThreadToMarkdown,
  filterThreads,
  groupThreadsByDate,
  parseStoredThreads,
  safeFilename,
  SIDEBAR_STORAGE_KEY,
  STORAGE_KEY,
} from "../utils/threads";

function loadInitialThreads(): ChatThread[] {
  if (typeof window === "undefined") return [];
  try {
    return parseStoredThreads(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

function loadInitialSidebarOpen(): boolean {
  if (typeof window === "undefined") return true;
  if (window.innerWidth < 768) return false;
  try {
    const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (stored === "false") return false;
    return true;
  } catch {
    return true;
  }
}

export function useChatStore() {
  const [threads, setThreads] = useState<ChatThread[]>(() => {
    const loaded = loadInitialThreads();
    if (loaded.length > 0) return loaded;
    return [createThread("gemini-helium", "balanced")];
  });

  const [activeThreadId, setActiveThreadId] = useState<string>(() => {
    const loaded = loadInitialThreads();
    return loaded.length > 0 ? loaded[0].id : "";
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(loadInitialSidebarOpen);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingThreadId, setStreamingThreadId] = useState<string | null>(null);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [serverConfigured, setServerConfigured] = useState<boolean | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const threadsRef = useRef(threads);
  threadsRef.current = threads;

  // Ensure activeThreadId always points to an existing thread
  useEffect(() => {
    if (!activeThreadId || !threads.some((t) => t.id === activeThreadId)) {
      if (threads.length > 0) {
        setActiveThreadId(threads[0].id);
      } else {
        const fresh = createThread("gemini-helium", "balanced");
        setThreads([fresh]);
        setActiveThreadId(fresh.id);
      }
    }
  }, [activeThreadId, threads]);

  // Persist threads to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(threads));
    } catch {
      // Ignore storage quota errors
    }
  }, [threads]);

  // Persist desktop sidebar preference
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 768) {
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(sidebarOpen));
      } catch {
        // Ignore storage errors
      }
    }
  }, [sidebarOpen]);

  // Check if Gemini API key is configured server-side
  useEffect(() => {
    let active = true;
    checkServerHealth().then((status) => {
      if (active) setServerConfigured(status.configured);
    });
    return () => {
      active = false;
    };
  }, []);

  const activeThread = useMemo(() => {
    return threads.find((t) => t.id === activeThreadId) ?? threads[0] ?? null;
  }, [threads, activeThreadId]);

  const filteredGroups = useMemo(() => {
    const visible = threads.filter((t) => t.messages.length > 0);
    const matched = filterThreads(visible, searchQuery);
    return groupThreadsByDate(matched);
  }, [threads, searchQuery]);

  const totalSavedThreads = useMemo(
    () => threads.filter((t) => t.messages.length > 0).length,
    [threads]
  );

  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const createNewThread = useCallback(() => {
    stopGeneration();
    const current = threadsRef.current.find((t) => t.id === activeThreadId);
    const defaultModel: GeminiModelId = current?.model ?? "gemini-helium";
    const defaultMode: ResponseMode = current?.mode ?? "balanced";

    // Reuse existing empty active thread to avoid cluttering the list
    if (current && current.messages.length === 0) {
      setSearchQuery("");
      return current.id;
    }

    const existingEmpty = threadsRef.current.find((t) => t.messages.length === 0);
    if (existingEmpty) {
      setThreads((prev) =>
        prev.map((t) =>
          t.id === existingEmpty.id
            ? { ...t, model: defaultModel, mode: defaultMode, updatedAt: Date.now() }
            : t
        )
      );
      setActiveThreadId(existingEmpty.id);
      setSearchQuery("");
      return existingEmpty.id;
    }

    const fresh = createThread(defaultModel, defaultMode);
    setThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
    setSearchQuery("");
    return fresh.id;
  }, [activeThreadId, stopGeneration]);

  const selectThread = useCallback(
    (threadId: string) => {
      if (threadId === activeThreadId) return;
      stopGeneration();
      setActiveThreadId(threadId);
    },
    [activeThreadId, stopGeneration]
  );

  const renameThread = useCallback((threadId: string, newTitle: string) => {
    const cleaned = newTitle.trim().slice(0, 80);
    if (!cleaned) return;
    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? { ...t, title: cleaned, titleGenerated: true, updatedAt: Date.now() }
          : t
      )
    );
  }, []);

  const deleteThread = useCallback(
    (threadId: string) => {
      if (streamingThreadId === threadId) {
        stopGeneration();
      }
      setThreads((prev) => {
        const remaining = prev.filter((t) => t.id !== threadId);
        if (remaining.length === 0) {
          const fresh = createThread("gemini-helium", "balanced");
          setActiveThreadId(fresh.id);
          return [fresh];
        }
        if (activeThreadId === threadId) {
          const sorted = [...remaining].sort((a, b) => b.updatedAt - a.updatedAt);
          setActiveThreadId(sorted[0].id);
        }
        return remaining;
      });
    },
    [activeThreadId, stopGeneration, streamingThreadId]
  );

  const updateThreadModel = useCallback((threadId: string, model: GeminiModelId) => {
    setThreads((prev) =>
      prev.map((t) => (t.id === threadId ? { ...t, model } : t))
    );
  }, []);

  const updateThreadMode = useCallback((threadId: string, mode: ResponseMode) => {
    setThreads((prev) =>
      prev.map((t) => (t.id === threadId ? { ...t, mode } : t))
    );
  }, []);

  const exportThread = useCallback((threadId: string) => {
    const target = threadsRef.current.find((t) => t.id === threadId);
    if (!target || target.messages.length === 0) return;
    const markdown = exportThreadToMarkdown(target);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = safeFilename(target.title);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, []);

  const runStreamingTurn = useCallback(
    async (
      threadId: string,
      historyMessages: ChatMessage[],
      model: GeminiModelId,
      mode: ResponseMode,
      assistantMsgId: string
    ) => {
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsStreaming(true);
      setStreamingThreadId(threadId);
      setStreamingMessageId(assistantMsgId);

      const apiMessages = historyMessages
        .filter((m) => m.content.trim().length > 0)
        .map((m) => ({
          role: m.role,
          content: m.content,
        }));

      let accumulated = "";

      await streamChatCompletion(
        {
          messages: apiMessages,
          model,
          mode,
          signal: controller.signal,
        },
        {
          onDelta: (chunk) => {
            accumulated += chunk;
            const snapshot = accumulated;
            setThreads((prev) =>
              prev.map((t) =>
                t.id === threadId
                  ? {
                      ...t,
                      updatedAt: Date.now(),
                      messages: t.messages.map((m) =>
                        m.id === assistantMsgId ? { ...m, content: snapshot } : m
                      ),
                    }
                  : t
              )
            );
          },
          onDone: () => {
            const wasStopped = controller.signal.aborted;
            setThreads((prev) =>
              prev.map((t) =>
                t.id === threadId
                  ? {
                      ...t,
                      updatedAt: Date.now(),
                      messages: t.messages.map((m) =>
                        m.id === assistantMsgId
                          ? {
                              ...m,
                              content: accumulated,
                              stopped: wasStopped ? true : undefined,
                            }
                          : m
                      ),
                    }
                  : t
              )
            );
            if (abortControllerRef.current === controller) {
              abortControllerRef.current = null;
            }
            setIsStreaming(false);
            setStreamingThreadId(null);
            setStreamingMessageId(null);
          },
          onError: (error: ChatError) => {
            if (error.code === "missing_key") {
              setServerConfigured(false);
            }
            setThreads((prev) =>
              prev.map((t) =>
                t.id === threadId
                  ? {
                      ...t,
                      updatedAt: Date.now(),
                      messages: t.messages.map((m) =>
                        m.id === assistantMsgId
                          ? { ...m, content: accumulated, error }
                          : m
                      ),
                    }
                  : t
              )
            );
            if (abortControllerRef.current === controller) {
              abortControllerRef.current = null;
            }
            setIsStreaming(false);
            setStreamingThreadId(null);
            setStreamingMessageId(null);
          },
        }
      );
    },
    []
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const content = rawText.trim();
      if (!content || isStreaming) return;

      const target = activeThread ?? createThread("gemini-helium", "balanced");
      const threadId = target.id;
      const isFirstTurn = target.messages.length === 0;
      const now = Date.now();

      const userMessage: ChatMessage = {
        id: createId("usr"),
        role: "user",
        content,
        createdAt: now,
      };

      const assistantMessage: ChatMessage = {
        id: createId("dev"),
        role: "assistant",
        content: "",
        createdAt: now + 1,
        model: target.model,
        mode: target.mode,
      };

      const historyForApi = [...target.messages, userMessage];

      setThreads((prev) => {
        const exists = prev.some((t) => t.id === threadId);
        const updatedTitle = isFirstTurn ? deriveFallbackTitle(content) : target.title;
        if (!exists) {
          return [
            {
              ...target,
              title: updatedTitle,
              updatedAt: now,
              messages: [userMessage, assistantMessage],
            },
            ...prev,
          ];
        }
        return prev.map((t) =>
          t.id === threadId
            ? {
                ...t,
                title: updatedTitle,
                updatedAt: now,
                messages: [...t.messages, userMessage, assistantMessage],
              }
            : t
        );
      });

      // Kick off auto-title generation asynchronously on the first turn
      if (isFirstTurn && !target.titleGenerated) {
        void generateThreadTitle(content).then((aiTitle) => {
          if (!aiTitle) return;
          setThreads((prev) =>
            prev.map((t) =>
              t.id === threadId && !t.titleGenerated
                ? { ...t, title: aiTitle, titleGenerated: true }
                : t
            )
          );
        });
      }

      await runStreamingTurn(
        threadId,
        historyForApi,
        target.model,
        target.mode,
        assistantMessage.id
      );
    },
    [activeThread, isStreaming, runStreamingTurn]
  );

  const regenerateLastResponse = useCallback(async () => {
    if (!activeThread || isStreaming) return;
    const msgs = activeThread.messages;
    if (msgs.length === 0) return;

    // Find the last user message and replace everything after it
    let lastUserIndex = -1;
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === "user") {
        lastUserIndex = i;
        break;
      }
    }
    if (lastUserIndex === -1) return;

    const preserved = msgs.slice(0, lastUserIndex + 1);
    const assistantMessage: ChatMessage = {
      id: createId("dev"),
      role: "assistant",
      content: "",
      createdAt: Date.now(),
      model: activeThread.model,
      mode: activeThread.mode,
    };

    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? { ...t, updatedAt: Date.now(), messages: [...preserved, assistantMessage] }
          : t
      )
    );

    await runStreamingTurn(
      activeThread.id,
      preserved,
      activeThread.model,
      activeThread.mode,
      assistantMessage.id
    );
  }, [activeThread, isStreaming, runStreamingTurn]);

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => !prev);
  }, []);

  return {
    threads,
    activeThread,
    activeThreadId,
    filteredGroups,
    totalSavedThreads,
    searchQuery,
    setSearchQuery,
    sidebarOpen,
    setSidebarOpen,
    toggleSidebar,
    isStreaming,
    streamingMessageId,
    serverConfigured,
    createNewThread,
    selectThread,
    renameThread,
    deleteThread,
    updateThreadModel,
    updateThreadMode,
    exportThread,
    sendMessage,
    stopGeneration,
    regenerateLastResponse,
  };
}
