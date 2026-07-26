import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { Sidebar } from "./components/Sidebar";
import { TerminalGrid } from "./components/TerminalGrid";
import { DiffPanel } from "./components/DiffPanel";
import { useAppStore } from "./stores/appStore";
import type { PtyExitEvent } from "./lib/types";

function App() {
  const refresh = useAppStore((s) => s.refresh);
  const error = useAppStore((s) => s.error);
  const setError = useAppStore((s) => s.setError);
  const onSessionExit = useAppStore((s) => s.onSessionExit);
  const loading = useAppStore((s) => s.loading);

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

  return (
    <div className="flex h-full flex-col bg-zinc-950 text-zinc-100">
      <header className="flex h-9 items-center gap-3 border-b border-zinc-800 px-3 text-xs">
        <span className="font-semibold tracking-wide">Alur</span>
        <span className="text-zinc-600">Phase 1 · Terminal Shell</span>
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
      </div>
    </div>
  );
}

export default App;
