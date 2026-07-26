# Alur

Multi-agent parallel coding orchestrator — run OpenCode / Claude Code / Codex sessions in isolated git worktrees from one desktop dashboard, with shared tasks, knowledge, mailbox, and review/merge.

**Status:** v0.2.0-alpha (Phase 1–3)  
**Stack:** Tauri 2 · React · TypeScript · Tailwind · portable-pty · xterm.js · MCP + SQLite  
**License:** MIT

## Features

### Phase 1 — Terminal shell
- Multi-pane terminal grid (xterm.js, coalesced PTY I/O)
- Git worktree isolation (`alur/<name>` under `.alur/`)
- Agent picker: OpenCode, Claude Code, Codex
- Diff viewer, open folder, exit/error UX

### Phase 2 — Shared context
- Local MCP server (`packages/mcp-server`)
- Shared SQLite tasks + project knowledge
- Auto MCP config per worktree (`.mcp.json`, `opencode.json`)

### Phase 3 — Swarm
- Roles: builder / reviewer / scout / coordinator
- Mailbox (UI + MCP)
- Dispatch, submit review, approve & merge (with safety preflight)

## Prerequisites

- Node.js 22+ recommended (20+ minimum; MCP uses `node:sqlite`)
- pnpm 9+
- Rust (stable) + platform C toolchain (MSVC Build Tools on Windows)
- Git
- OpenCode and/or Claude Code / Codex on PATH

## Develop

```bash
pnpm install
pnpm tauri dev
```

If Rust was just installed, open a **new** terminal or:

```powershell
$env:Path = "$env:USERPROFILE\.cargo\bin;" + $env:Path
pnpm tauri dev
```

`pnpm tauri` prepends `~/.cargo/bin` via `scripts/with-cargo.mjs`.

## Test

```bash
pnpm test          # MCP smoke + path + frontend tsc
pnpm test:rust     # cargo test in src-tauri
```

## Build (alpha package)

```bash
pnpm mcp:build
pnpm tauri build
```

Setelah build, **tidak perlu buka dari terminal**:

| Cara | Path (Windows) |
|------|----------------|
| Double-click exe | `src-tauri\target\release\alur.exe` |
| Installer NSIS | `src-tauri\target\release\bundle\nsis\Alur_0.2.0_x64-setup.exe` |
| Installer MSI | `src-tauri\target\release\bundle\msi\Alur_0.2.0_x64_en-US.msi` |

- `pnpm tauri dev` = mode development (butuh terminal + Vite)
- `alur.exe` / setup = app standalone (buka seperti app biasa)

See [RELEASE.md](./RELEASE.md) for alpha install notes and limitations.

## Worktree layout

```
{repoParent}/.alur/{repoName}/{workspaceName}/
```

Branches: `alur/<workspace-name>`

## Data

- App state: platform data dir / `com.alur.app/state.json`
- Tasks / knowledge / mailbox: `com.alur.app/alur.db`  
  - Windows: `%APPDATA%\com.alur.app\alur.db`  
  - Override: `ALUR_DB_PATH`

## Docs

- [PRD](./PRD%20alur%20-%20multi%20agent%20orchestrator.md)
- [Changelog](./CHANGELOG.md)
- [Release notes](./RELEASE.md)
- [MCP server](./packages/mcp-server/README.md)

## Roadmap (post-v1)

- Deeper Codex / Cursor CLI integration
- Final product name
- Broader cross-platform smoke + signed installers
