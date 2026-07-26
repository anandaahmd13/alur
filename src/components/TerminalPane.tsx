import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { openPath } from "@tauri-apps/plugin-opener";
import { api } from "../lib/api";
import type { PtyDataEvent, Workspace } from "../lib/types";
import { useAppStore } from "../stores/appStore";

function decodeBase64(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

interface Props {
  workspace: Workspace;
  active: boolean;
  onFocus: () => void;
}

export function TerminalPane({ workspace, active, onFocus }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const sessionRef = useRef<string | null>(workspace.sessionId);
  const spawn = useAppStore((s) => s.spawn);
  const stop = useAppStore((s) => s.stop);
  const setAgent = useAppStore((s) => s.setAgent);
  const setRole = useAppStore((s) => s.setRole);
  const loadDiff = useAppStore((s) => s.loadDiff);
  const setError = useAppStore((s) => s.setError);
  const agents = useAppStore((s) => s.agents);

  useEffect(() => {
    sessionRef.current = workspace.sessionId;
  }, [workspace.sessionId]);

  useEffect(() => {
    if (!containerRef.current || termRef.current) return;

    const term = new Terminal({
      cursorBlink: true,
      fontSize: 13,
      fontFamily: 'Cascadia Code, Consolas, "Courier New", monospace',
      theme: {
        background: "#09090b",
        foreground: "#e4e4e7",
        cursor: "#a1a1aa",
        selectionBackground: "#3f3f46",
      },
      allowProposedApi: true,
      scrollback: 5000,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(containerRef.current);
    fit.fit();
    termRef.current = term;
    fitRef.current = fit;

    const onData = term.onData((data) => {
      const sid = sessionRef.current;
      if (sid) void api.ptyWrite(sid, data);
    });

    const ro = new ResizeObserver(() => {
      fit.fit();
      const sid = sessionRef.current;
      if (sid && term.cols && term.rows) {
        void api.ptyResize(sid, term.cols, term.rows);
      }
    });
    ro.observe(containerRef.current);

    return () => {
      onData.dispose();
      ro.disconnect();
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
    };
  }, []);

  // Coalesce PTY chunks to one xterm write per animation frame (multi-pane load).
  useEffect(() => {
    let unlisten: UnlistenFn | undefined;
    let buffer = "";
    let raf: number | null = null;

    const flush = () => {
      raf = null;
      if (!buffer) return;
      const chunk = buffer;
      buffer = "";
      termRef.current?.write(chunk);
    };

    void listen<PtyDataEvent>("pty-data", (event) => {
      if (event.payload.sessionId !== sessionRef.current) return;
      buffer += decodeBase64(event.payload.data);
      if (raf == null) {
        raf = requestAnimationFrame(flush);
      }
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      unlisten?.();
      if (raf != null) cancelAnimationFrame(raf);
      if (buffer) termRef.current?.write(buffer);
    };
  }, []);

  useEffect(() => {
    if (active) termRef.current?.focus();
  }, [active]);

  const handleStart = async () => {
    const info = agents.find((a) => a.agentType === workspace.agentType);
    if (info && !info.available) {
      const msg = `${workspace.agentType} not found on PATH. Install the CLI and restart Alur.`;
      setError(msg);
      return;
    }
    try {
      fitRef.current?.fit();
      const cols = termRef.current?.cols ?? 80;
      const rows = termRef.current?.rows ?? 24;
      termRef.current?.reset();
      const ws = await spawn(workspace.id, cols, rows);
      sessionRef.current = ws.sessionId;
      termRef.current?.focus();
    } catch (e) {
      setError(String(e));
    }
  };

  const handleStop = async () => {
    try {
      await stop(workspace.id);
      sessionRef.current = null;
    } catch (e) {
      setError(String(e));
    }
  };

  const handleOpenFolder = async () => {
    try {
      await openPath(workspace.worktreePath);
    } catch (e) {
      setError(String(e));
    }
  };

  const statusColor =
    workspace.status === "running"
      ? "bg-emerald-400"
      : workspace.status === "error"
        ? "bg-red-400"
        : workspace.status === "exited"
          ? "bg-amber-400"
          : "bg-zinc-500";

  const statusLabel =
    workspace.status === "running"
      ? "running"
      : workspace.status === "error"
        ? "error"
        : workspace.status === "exited"
          ? "exited"
          : "idle";

  return (
    <div
      className={`flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border ${
        active ? "border-sky-500/70" : "border-zinc-800"
      } bg-zinc-950`}
      onMouseDown={onFocus}
    >
      <div className="flex items-center gap-2 border-b border-zinc-800 px-2 py-1.5 text-xs">
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${statusColor}`}
          title={statusLabel}
        />
        <span className="font-medium text-zinc-200">{workspace.name}</span>
        <span className="truncate text-zinc-500">{workspace.branch}</span>
        <span className="hidden text-[10px] uppercase tracking-wide text-zinc-600 sm:inline">
          {statusLabel}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <select
            className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-300"
            value={workspace.role ?? "builder"}
            onChange={(e) =>
              void setRole(
                workspace.id,
                e.target.value as
                  | "builder"
                  | "reviewer"
                  | "scout"
                  | "coordinator",
              )
            }
          >
            <option value="builder">builder</option>
            <option value="reviewer">reviewer</option>
            <option value="scout">scout</option>
            <option value="coordinator">coord</option>
          </select>
          <select
            className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-300"
            value={workspace.agentType}
            disabled={workspace.status === "running"}
            onChange={(e) =>
              void setAgent(
                workspace.id,
                e.target.value as "opencode" | "claude" | "codex",
              )
            }
          >
            <option value="opencode">OpenCode</option>
            <option value="claude">Claude</option>
            <option value="codex">Codex</option>
          </select>
          {workspace.status === "running" ? (
            <button
              className="rounded bg-zinc-800 px-2 py-0.5 hover:bg-zinc-700"
              onClick={() => void handleStop()}
            >
              Stop
            </button>
          ) : (
            <button
              className="rounded bg-sky-600 px-2 py-0.5 text-white hover:bg-sky-500"
              onClick={() => void handleStart()}
            >
              Start
            </button>
          )}
          <button
            className="rounded bg-zinc-800 px-2 py-0.5 hover:bg-zinc-700"
            onClick={() => void loadDiff(workspace.id)}
          >
            Diff
          </button>
          <button
            className="rounded bg-zinc-800 px-2 py-0.5 hover:bg-zinc-700"
            title="Open worktree folder"
            onClick={() => void handleOpenFolder()}
          >
            Folder
          </button>
        </div>
      </div>
      {workspace.lastError && (
        <div className="border-b border-red-900/50 bg-red-950/40 px-2 py-1 text-[11px] text-red-300">
          {workspace.lastError}
        </div>
      )}
      <div ref={containerRef} className="min-h-0 flex-1" />
    </div>
  );
}
