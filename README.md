# Alur

Multi-agent parallel coding orchestrator — run OpenCode / Claude Code sessions in isolated git worktrees from one desktop dashboard.

**Status:** Phase 1 (Terminal Shell)  
**Stack:** Tauri 2 · React · TypeScript · Tailwind · portable-pty · xterm.js  
**License:** MIT

## Features (Phase 1)

- Open a git repo and create multiple workspaces
- Each workspace = `git worktree` + branch `alur/<name>`
- Multi-pane terminal grid (xterm.js) with coalesced PTY rendering
- Agent picker: OpenCode (default) or Claude Code
- Per-workspace git diff viewer
- Open worktree folder in OS file manager
- Clear exit/error status when agent/auth fails

## Prerequisites

- Node.js 20+
- pnpm
- Rust (stable) + platform C toolchain (MSVC Build Tools on Windows)
- Git
- [OpenCode](https://opencode.ai) and/or Claude Code on PATH

## Develop

```bash
pnpm install
pnpm tauri dev
```

Requires Rust (`cargo` on PATH). If you just installed rustup, **open a new terminal**, or use:

```powershell
$env:Path = "$env:USERPROFILE\.cargo\bin;" + $env:Path
pnpm tauri dev
```

`pnpm tauri` auto-prepends `~/.cargo/bin` via `scripts/with-cargo.mjs`.

## Build

```bash
pnpm tauri build
```

## Worktree layout

```
{repoParent}/.alur/{repoName}/{workspaceName}/
```

Branches: `alur/<workspace-name>`

## Shared context (Phase 2)

- Tasks + knowledge live in SQLite: `%APPDATA%/com.alur.app/alur.db` on Windows (override `ALUR_DB_PATH`)
- MCP server package: `packages/mcp-server` (`pnpm mcp:build`, `pnpm mcp:dev`)
- Creating a workspace writes `.mcp.json` + `opencode.json` MCP entry into the worktree

## Swarm (Phase 3)

- Workspace roles: builder / reviewer / scout / coordinator
- Mailbox panel + MCP `send_message` / `read_messages`
- **Dispatch** assigns unassigned todos to idle builders
- **Submit review** → notifies reviewers; **Approve & merge** merges branch into default base

## Phase roadmap

1. **Phase 1** — Terminal shell
2. **Phase 2** — Shared context MCP server
3. **Phase 3** — Swarm orchestration
