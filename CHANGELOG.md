# Changelog

All notable changes to Alur are documented here.

## [0.2.0-alpha] — 2026-07-26

First public alpha spanning Phase 1–3 of the PRD.

### Phase 1 — Terminal shell
- Tauri 2 desktop app with multi-pane xterm.js terminals
- Git worktree isolation (`alur/<name>` branches under `.alur/`)
- Agent picker: OpenCode, Claude Code, Codex (PATH detection)
- Diff viewer, open folder, PTY throttle, exit/error UX
- Windows PATH wrapper for `pnpm tauri` (`scripts/with-cargo.mjs`)

### Phase 2 — Shared context
- Local MCP server (`@alur/mcp-server`) over stdio
- Shared SQLite (`%APPDATA%/com.alur.app/alur.db` on Windows)
- Tasks + project knowledge UI and MCP tools
- Auto-write `.mcp.json` / `opencode.json` per worktree

### Phase 3 — Swarm
- Workspace roles: builder, reviewer, scout, coordinator
- Shared mailbox (UI + MCP `send_message` / `read_messages`)
- Auto-dispatch todos to idle builders
- Submit for review + approve & merge into default branch

### Fixes
- MCP default DB path aligned with Tauri `dirs::data_dir()` (Roaming on Windows)
- Merge preflight: dirty tree, in-progress merge/rebase, basic conflict probe

## [0.1.0] — 2026-07-26

Initial Phase 1 scaffold and foundation.
