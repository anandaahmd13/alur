import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { Sidebar } from "./components/Sidebar";
import { TerminalGrid } from "./components/TerminalGrid";
import { DiffPanel } from "./components/DiffPanel";
import { TaskPanel } from "./components/TaskPanel";
import { KnowledgePanel } from "./components/KnowledgePanel";
import { MailboxPanel } from "./components/MailboxPanel";
import { useAppStore } from "./stores/appStore";
import type { PtyExitEvent } from "./lib/types";

function App() {
  const refresh = useAppStore((s) => s.refresh);
  const error = useAppStore((s) => s.error);
  const setError = useAppStore((s) => s.setError);
  const onSessionExit = useAppStore((s) => s.onSessionExit);
  const loading = useAppStore((s) => s.loading);
  const showTasks = useAppStore((s) => s.showTasks);
  const showKnowledge = useAppStore((s) => s.showKnowledge);
  const showMailbox = useAppStore((s) => s.showMailbox);
  const setShowTasks = useAppStore((s) => s.setShowTasks);
  const setShowKnowledge = useAppStore((s) => s.setShowKnowledge);
  const setShowMailbox = useAppStore((s) => s.setShowMailbox);
  const setShowDiff = useAppStore((s) => s.setShowDiff);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listen<PtyExitEvent>("pty-exit", (event) => {
      void onSessionExit(
        event.payload.sessionId,
        event.payload.workspaceId,
        event.payload.code,
      );
    }).then((fn) => {
      unlisten = fn;
    });
    return () => unlisten?.();
  }, [onSessionExit]);

  const togglePanel = (panel: "tasks" | "knowledge" | "mailbox") => {
    const isOpen =
      panel === "tasks"
        ? showTasks
        : panel === "knowledge"
          ? showKnowledge
          : showMailbox;
    setShowTasks(panel === "tasks" && !isOpen);
    setShowKnowledge(panel === "knowledge" && !isOpen);
    setShowMailbox(panel === "mailbox" && !isOpen);
    setShowDiff(false);
  };

  return (
    <div className="flex h-full flex-col bg-zinc-950 text-zinc-100">
      <header className="flex h-9 items-center gap-3 border-b border-zinc-800 px-3 text-xs">
        <span className="font-semibold tracking-wide">Alur</span>
        <span className="text-zinc-600">Phase 3 · Swarm</span>
        <div className="flex items-center gap-1">
          <button
            className={`rounded px-2 py-0.5 ${
              showTasks
                ? "bg-zinc-100 text-zinc-900"
                : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
            }`}
            onClick={() => togglePanel("tasks")}
          >
            Tasks
          </button>
          <button
            className={`rounded px-2 py-0.5 ${
              showKnowledge
                ? "bg-zinc-100 text-zinc-900"
                : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
            }`}
            onClick={() => togglePanel("knowledge")}
          >
            Knowledge
          </button>
          <button
            className={`rounded px-2 py-0.5 ${
              showMailbox
                ? "bg-zinc-100 text-zinc-900"
                : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
            }`}
            onClick={() => togglePanel("mailbox")}
          >
            Mailbox
          </button>
        </div>
        {loading && <span className="text-zinc-500">Working…</span>}
        {error && (
          <div className="ml-auto flex max-w-[50%] items-center gap-2 truncate text-red-400">
            <span className="truncate" title={error}>
              {error}
            </span>
            <button
              className="shrink-0 text-zinc-500 hover:text-zinc-300"
              onClick={() => setError(null)}
            >
              dismiss
            </button>
          </div>
        )}
      </header>
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="flex min-w-0 flex-1 flex-col">
          <TerminalGrid />
        </main>
        <DiffPanel />
        <TaskPanel />
        <KnowledgePanel />
        <MailboxPanel />
      </div>
    </div>
  );
}

export default App;
