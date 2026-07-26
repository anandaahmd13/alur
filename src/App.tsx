import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { Sidebar } from "./components/Sidebar";
import { TerminalGrid } from "./components/TerminalGrid";
import { DiffPanel } from "./components/DiffPanel";
import { TaskPanel } from "./components/TaskPanel";
import { KnowledgePanel } from "./components/KnowledgePanel";
import { MailboxPanel } from "./components/MailboxPanel";
import { Button } from "./components/ui";
import { cn } from "./lib/cn";
import { useAppStore } from "./stores/appStore";
import type { PtyExitEvent } from "./lib/types";

const NOTICE_TONE = {
  error: {
    className: "border-status-error/25 bg-status-error/10 text-status-error",
    role: "alert" as const,
  },
  success: {
    className:
      "border-status-running/25 bg-status-running/10 text-status-running",
    role: "status" as const,
  },
  info: {
    className: "border-accent/25 bg-accent/10 text-accent-hover",
    role: "status" as const,
  },
};

const PANELS = [
  { key: "tasks", label: "Tasks" },
  { key: "knowledge", label: "Knowledge" },
  { key: "mailbox", label: "Mailbox" },
] as const;

function App() {
  const refresh = useAppStore((s) => s.refresh);
  const notice = useAppStore((s) => s.notice);
  const setNotice = useAppStore((s) => s.setNotice);
  const onSessionExit = useAppStore((s) => s.onSessionExit);
  const loading = useAppStore((s) => s.loading);
  const showTasks = useAppStore((s) => s.showTasks);
  const showKnowledge = useAppStore((s) => s.showKnowledge);
  const showMailbox = useAppStore((s) => s.showMailbox);
  const setShowTasks = useAppStore((s) => s.setShowTasks);
  const setShowKnowledge = useAppStore((s) => s.setShowKnowledge);
  const setShowMailbox = useAppStore((s) => s.setShowMailbox);
  const setShowDiff = useAppStore((s) => s.setShowDiff);
  const messages = useAppStore((s) => s.messages);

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

  const isOpen = {
    tasks: showTasks,
    knowledge: showKnowledge,
    mailbox: showMailbox,
  };

  const togglePanel = (panel: "tasks" | "knowledge" | "mailbox") => {
    // Instant — high-frequency chrome, so no open/close animation.
    const open = isOpen[panel];
    setShowTasks(panel === "tasks" && !open);
    setShowKnowledge(panel === "knowledge" && !open);
    setShowMailbox(panel === "mailbox" && !open);
    setShowDiff(false);
  };

  const unread = messages.filter((m) => !m.read).length;
  const tone = notice ? NOTICE_TONE[notice.tone] : null;

  return (
    /* Root stays transparent so the window's Mica backdrop reaches the chrome. */
    <div className="flex h-full flex-col text-fg">
      <header className="flex h-13 shrink-0 items-center gap-3 border-b border-border-subtle bg-surface-raised/70 px-4 text-xs backdrop-blur-xl">
        <span className="text-base font-semibold tracking-tight">Alur</span>
        <span className="rounded-full border border-border px-1.5 py-px text-micro text-muted">
          Phase 3 · Swarm
        </span>

        <div
          className="flex items-center gap-0.5 rounded-md bg-surface p-0.5 ring-1 ring-inset ring-border-subtle"
          role="toolbar"
          aria-label="Panels"
        >
          {PANELS.map((p) => {
            const open = isOpen[p.key];
            return (
              <Button
                key={p.key}
                size="sm"
                variant={open ? "toggleOn" : "toggle"}
                aria-pressed={open}
                aria-label={`${p.label} panel`}
                onClick={() => togglePanel(p.key)}
              >
                {p.label}
                {p.key === "mailbox" && unread > 0 && (
                  <span
                    className={cn(
                      "ml-1 rounded-full px-1 text-micro tabular-nums",
                      open
                        ? "bg-surface/15 text-surface"
                        : "bg-accent/15 text-accent-hover",
                    )}
                  >
                    {unread}
                  </span>
                )}
              </Button>
            );
          })}
        </div>

        {loading && (
          <span className="flex items-center gap-1.5 text-muted">
            <span
              className="h-1 w-1 animate-pulse rounded-full bg-muted"
              aria-hidden="true"
            />
            Working…
          </span>
        )}

        {notice && tone && (
          <div
            className={cn(
              "ml-auto flex min-w-0 max-w-[52%] items-center gap-2 rounded-md border px-2 py-1",
              tone.className,
            )}
            role={tone.role}
          >
            <span className="truncate" title={notice.message}>
              {notice.message}
            </span>
            <Button
              variant="ghost"
              size="xs"
              className="shrink-0"
              aria-label="Dismiss notice"
              onClick={() => setNotice(null)}
            >
              ✕
            </Button>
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
