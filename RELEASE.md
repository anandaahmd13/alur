# Alur v0.2.0-alpha — release notes

**Multi-agent parallel coding orchestrator** (local-first, open source).

## Install (dev / alpha)

```bash
git clone https://github.com/anandaahmd13/alur
cd alur
pnpm install
pnpm tauri dev
```

### Prerequisites
- Node 22+ recommended (20+ minimum; MCP uses `node:sqlite`)
- pnpm 9+
- Rust stable + platform C toolchain
- Git
- OpenCode and/or Claude Code / Codex on PATH

### Desktop package (optional)

```bash
pnpm mcp:build
pnpm tauri build
```

Artifacts land under `src-tauri/target/release/bundle/` (platform-specific).

## Quick start

1. **Open** a git repository
2. Create workspaces (pick role: builder / reviewer / …)
3. **Start** an agent per pane
4. Use **Tasks** / **Knowledge** / **Mailbox** for shared context
5. **Dispatch** → builder works → **Submit review** → **Approve & merge**

## Known limitations (alpha)

- Merge requires a **clean** primary repo worktree; conflicts must be resolved outside Alur
- Full GUI/PTY e2e is manual (CI covers MCP + Rust unit + frontend build)
- Codex/Cursor support is PATH spawn only (no deep product integration)
- Product name “Alur” is still a working title
- Cross-platform smoke focused on Windows so far

## Feedback

https://github.com/anandaahmd13/alur/issues
