import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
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
  const loadDiff = useAppStore((s) => s.loadDiff);
  const setError = useAppStore((s) => s.setError);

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

  useEffect(() => {
    let unlisten: UnlistenFn | undefined;
    void listen<PtyDataEvent>("pty-data", (event) => {
      if (event.payload.sessionId !== sessionRef.current) return;
      termRef.current?.write(decodeBase64(event.payload.data));
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    if (active) termRef.current?.focus();
  }, [active]);

  const handleStart = async () => {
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

  const statusColor =
    workspace.status === "running"
      ? "bg-emerald-400"
      : workspace.status === "error"
        ? "bg-red-400"
        : workspace.status === "exited"
          ? "bg-amber-400"
          : "bg-zinc-500";

  return (
    <div
      className={`flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border ${
        active ? "border-sky-500/70" : "border-zinc-800"
      } bg-zinc-950`}
      onMouseDown={onFocus}
    >
      <div className="flex items-center gap-2 border-b border-zinc-800 px-2 py-1.5 text-xs">
        <span className={`h-2 w-2 rounded-full ${statusColor}`} />
        <span className="font-medium text-zinc-200">{workspace.name}</span>
        <span className="truncate text-zinc-500">{workspace.branch}</span>
        <div className="ml-auto flex items-center gap-1">
          <select
            className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-300"
            value={workspace.agentType}
            disabled={workspace.status === "running"}
            onChange={(e) =>
              void setAgent(workspace.id, e.target.value as "opencode" | "claude")
            }
          >
            <option value="opencode">OpenCode</option>
            <option value="claude">Claude</option>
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
