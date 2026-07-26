import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { openPath } from "@tauri-apps/plugin-opener";
import { api } from "../lib/api";
import type { PtyDataEvent, Workspace } from "../lib/types";
import { useAppStore } from "../stores/appStore";
import { Button, Select, StatusDot, statusLabel } from "./ui";
import { cn } from "../lib/cn";
import { token } from "../lib/token";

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
      // xterm takes JS options, not classes — read the same @theme tokens so
      // the terminal can't drift from the app surface (design.md §13.1).
      theme: {
        background: token("--color-surface", "#09090b"),
        foreground: token("--color-fg", "#f4f4f5"),
        cursor: token("--color-fg-secondary", "#a1a1aa"),
        selectionBackground: token("--color-surface-active", "#3f3f46"),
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

  const label = statusLabel(workspace.status);

  return (
    <div
      className={cn(
        "flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border bg-surface shadow-lg shadow-black/40",
        active
          ? "border-accent/50 ring-1 ring-accent/25"
          : "border-border-subtle",
      )}
      onMouseDown={onFocus}
    >
      <div
        className={cn(
          "flex items-center gap-2 border-b border-border-subtle px-2.5 py-2 text-xs",
          active ? "bg-surface-overlay" : "bg-surface-raised",
        )}
      >
        <StatusDot status={workspace.status} size="md" />
        <span className="shrink-0 font-medium tracking-tight text-fg">
          {workspace.name}
        </span>
        <span className="truncate font-mono text-micro text-muted">
          {workspace.branch}
        </span>
        <span className="hidden rounded-full border border-border px-1.5 py-px text-micro uppercase tracking-wide text-muted sm:inline">
          {label}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <Select
            compact
            raised
            text="caption"
            value={workspace.role ?? "builder"}
            aria-label={`${workspace.name} role`}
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
          </Select>
          <Select
            compact
            raised
            text="caption"
            value={workspace.agentType}
            disabled={workspace.status === "running"}
            aria-label={`${workspace.name} agent`}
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
          </Select>
          {workspace.status === "running" ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleStop()}
            >
              Stop
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={() => void handleStart()}
            >
              Start
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadDiff(workspace.id)}
          >
            Diff
          </Button>
          <Button
            variant="secondary"
            size="sm"
            title="Open worktree folder"
            onClick={() => void handleOpenFolder()}
          >
            Folder
          </Button>
        </div>
      </div>
      {workspace.lastError && (
        <div
          className="border-b border-status-error/25 bg-status-error/10 px-2.5 py-1.5 text-caption text-status-error"
          role="alert"
        >
          {workspace.lastError}
        </div>
      )}
      {/* xterm host — no transitions, ever */}
      <div ref={containerRef} className="min-h-0 flex-1" />
    </div>
  );
}
