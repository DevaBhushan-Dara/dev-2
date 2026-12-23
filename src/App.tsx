import { useEffect, useState } from "react";
import { Composer } from "./components/Composer";
import { Header } from "./components/Header";
import { MessageList } from "./components/MessageList";
import { Sidebar } from "./components/Sidebar";
import { useChatStore } from "./hooks/useChatStore";

export default function App() {
  const store = useChatStore();
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth < 768 : false
  );
  const [focusToken, setFocusToken] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const handleChange = (e: MediaQueryListEvent) => {
      setIsMobile(e.matches);
      if (e.matches) {
        store.setSidebarOpen(false);
      }
    };
    setIsMobile(mq.matches);
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global keyboard shortcuts: Ctrl/Cmd+K (new), Ctrl/Cmd+B (sidebar), Esc (stop)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        store.createNewThread();
        setFocusToken((n) => n + 1);
      } else if (mod && e.key.toLowerCase() === "b") {
        e.preventDefault();
        store.toggleSidebar();
      } else if (e.key === "Escape") {
        if (store.isStreaming) {
          e.preventDefault();
          store.stopGeneration();
        } else if (isMobile && store.sidebarOpen) {
          store.setSidebarOpen(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isMobile,
    store.createNewThread,
    store.isStreaming,
    store.setSidebarOpen,
    store.sidebarOpen,
    store.stopGeneration,
    store.toggleSidebar,
  ]);

  const activeThread = store.activeThread;

  return (
    <div
      className="flex h-full w-full overflow-hidden"
      style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-ivory)" }}
    >
      <Sidebar
        open={store.sidebarOpen}
        isMobile={isMobile}
        groups={store.filteredGroups}
        activeThreadId={store.activeThreadId}
        searchQuery={store.searchQuery}
        onSearchChange={store.setSearchQuery}
        onNewThread={() => {
          store.createNewThread();
          setFocusToken((n) => n + 1);
        }}
        onSelectThread={store.selectThread}
        onRenameThread={store.renameThread}
        onDeleteThread={store.deleteThread}
        onExportThread={store.exportThread}
        onCloseMobile={() => store.setSidebarOpen(false)}
      />

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header
          title={activeThread?.title ?? "New conversation"}
          hasMessages={Boolean(activeThread && activeThread.messages.length > 0)}
          sidebarOpen={store.sidebarOpen}
          model={activeThread?.model ?? "gemini-helium"}
          mode={activeThread?.mode ?? "balanced"}
          onToggleSidebar={store.toggleSidebar}
          onRenameTitle={(title) => {
            if (activeThread) store.renameThread(activeThread.id, title);
          }}
          onModelChange={(model) => {
            if (activeThread) store.updateThreadModel(activeThread.id, model);
          }}
          onModeChange={(mode) => {
            if (activeThread) store.updateThreadMode(activeThread.id, mode);
          }}
          onExport={() => {
            if (activeThread) store.exportThread(activeThread.id);
          }}
        />

        <MessageList
          messages={activeThread?.messages ?? []}
          isStreaming={store.isStreaming}
          streamingMessageId={store.streamingMessageId}
          serverConfigured={store.serverConfigured}
          onSelectStarter={(prompt) => {
            void store.sendMessage(prompt);
          }}
          onRegenerate={() => {
            void store.regenerateLastResponse();
          }}
        />

        <Composer
          isStreaming={store.isStreaming}
          onSend={(text) => {
            void store.sendMessage(text);
          }}
          onStop={store.stopGeneration}
          focusToken={focusToken}
        />
      </main>
    </div>
  );
}
