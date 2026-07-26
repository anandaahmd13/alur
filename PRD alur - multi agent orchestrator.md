# PRD: Alur — Multi-Agent Parallel Coding Orchestrator

**Status:** Draft v0.1
**Owner:** Nanda
**Target:** Public / open-source release
**Stack:** Tauri (Rust backend) + React + TypeScript

> "Alur" adalah nama kerja sementara — ganti kapan aja kalau ada nama lain yang lebih pas.

---

## 1. Problem Statement

Developer yang pakai coding agent (Claude Code, OpenCode, dll) dari terminal biasa kerja satu sesi sekaligus. Begitu mau jalanin beberapa task independen secara paralel, mereka harus:

- Buka banyak tab/window terminal manual
- Setup git worktree manual biar nggak saling tabrakan
- Nggak ada visibility terpusat: agent mana lagi ngerjain apa
- Nggak ada cara buat agent-agent itu koordinasi (semua kerja terisolasi total)

Alat sejenis yang sudah ada (Conductor, BridgeMind) membuktikan ada demand nyata, tapi:
- Conductor = isolasi total antar workspace, nggak ada koordinasi antar agent
- BridgeMind = closed-source, berbayar, terikat platform mereka

**Alur** mengisi celah ini: open-source, agent-agnostic (Claude Code + OpenCode dari awal), dan mendukung koordinasi antar-agent (bukan cuma isolasi).

## 2. Goals & Non-Goals

**Goals:**
- Jalankan banyak sesi CLI coding agent (Claude Code, OpenCode) secara paralel, tiap sesi terisolasi di git worktree sendiri
- Satu dashboard buat lihat semua sesi, statusnya, dan diff perubahan
- Shared context/task layer opsional biar agent-agent bisa "tahu" kerjaan satu sama lain
- Orchestration layer opsional buat role-based coordination (builder/reviewer/scout)
- Open-source, cross-platform (Mac dulu, lalu Linux/Windows)

**Non-Goals (v1):**
- Bukan cloud/hosted service — semuanya jalan lokal
- Bukan pengganti IDE — nggak ada code editor built-in, cukup diff viewer
- Belum coba dukung Codex CLI atau Cursor CLI (bisa masuk roadmap phase 4+)

## 3. Target Users

Developer solo atau tim kecil yang udah biasa pakai coding agent CLI dan mau scale dari "1 agent, 1 tugas" ke "N agent, N tugas paralel" tanpa harus subscribe platform berbayar.

## 4. Architecture Overview

Tiga layer independen, masing-masing bisa dipakai sendiri-sendiri atau digabung:

```
┌─────────────────────────────────────────────┐
│ Layer 3: Orchestration (Swarm)               │  ← role, mailbox, dispatch
├─────────────────────────────────────────────┤
│ Layer 2: Shared Context (MCP Server)         │  ← task store, shared memory
├─────────────────────────────────────────────┤
│ Layer 1: Terminal Shell (Tauri Desktop App)  │  ← multi-pane, worktree, diff
└─────────────────────────────────────────────┘
```

---

## PHASE 1 — Terminal Shell (Foundation)

**Tujuan:** Aplikasi desktop yang bisa jalanin banyak sesi Claude Code / OpenCode paralel, tiap sesi di git worktree terisolasi, dengan dashboard + diff viewer.

### 1.1 — Single Pane MVP
- Tauri shell dengan satu terminal pane (pakai `portable-pty` crate di Rust backend)
- Frontend render output pakai `xterm.js`
- Spawn command config-able (`claude` atau `opencode`)
- **Deliverable:** buka app → pilih folder proyek → command CLI jalan di dalamnya, bisa ketik & lihat output normal

### 1.2 — Workspace & Git Worktree Management
- Sidebar workspace (mirip screenshot Conductor: list workspace kayak "landing", "TEST", dll)
- Tiap workspace = 1 `git worktree add` otomatis di branch baru
- Create/archive/delete workspace dari UI
- **Deliverable:** bisa bikin 3 workspace dari 1 repo, masing-masing branch terpisah, tanpa conflict

### 1.3 — Multi-Pane Grid
- Layout grid/tiled buat nampilin banyak workspace sekaligus (seperti screenshot)
- Tiap pane independen: scroll, resize, focus
- Status indicator per pane (running / idle / needs input / error)
- **Deliverable:** tampilan grid 2x2 / 2x4 seperti di screenshot awal, semua sesi jalan real-time

### 1.4 — Agent Picker per Workspace
- Dropdown per workspace: pilih Claude Code atau OpenCode
- Config per agent (model, auth method — reuse existing CLI login, jangan handle API key sendiri)
- **Deliverable:** dalam 1 dashboard, workspace A jalanin Claude Code, workspace B jalanin OpenCode, tanpa masalah

### 1.5 — Diff Viewer
- Tampilkan git diff per workspace (before/after)
- Basic merge/PR action (atau minimal: copy branch info buat manual PR)
- **Deliverable:** review perubahan tiap workspace tanpa buka terminal git manual

---

## PHASE 2 — Shared Context Layer (MCP Server)

**Tujuan:** Layer opsional yang kasih Claude Code / OpenCode akses ke shared task list & project knowledge, biar nggak perlu kamu yang assign kerjaan manual ke tiap workspace.

### 2.1 — Local MCP Server Skeleton
- MCP server jalan lokal (Node.js/TypeScript), expose tools dasar: `list_tasks`, `create_task`, `claim_task`, `update_task_status`
- Storage: SQLite lokal (simple, no external DB)
- **Deliverable:** MCP server bisa di-`connect` dari Claude Code / OpenCode manual via config

### 2.2 — Task Lifecycle
- Task punya status: `todo → in-progress → in-review → done`
- Task punya field: title, description, acceptance criteria, assigned workspace
- **Deliverable:** bikin task dari UI Alur, agent di workspace tertentu bisa `claim_task` dan update status-nya sendiri

### 2.3 — Auto-Registration per Workspace
- Waktu workspace dibuat di Layer 1, otomatis connect ke MCP server dengan scope task tertentu
- **Deliverable:** nggak perlu setup MCP manual tiap kali bikin workspace baru — otomatis dari app

### 2.4 — Project Knowledge Store
- Shared notes/context yang bisa diakses semua agent (mirip "project knowledge" BridgeMind)
- **Deliverable:** agent di workspace manapun bisa query "apa acceptance criteria untuk task X" tanpa kamu copy-paste manual

---

## PHASE 3 — Orchestration (Swarm)

**Tujuan:** Layer opsional lanjutan — agent-agent bisa saling koordinasi lewat role & message passing, bukan cuma isolated task claiming.

### 3.1 — Role Definitions
- Role dasar: `builder`, `reviewer`, `scout` (explorasi/riset), `coordinator`
- Tiap workspace/agent bisa di-assign role saat dibuat
- **Deliverable:** UI buat set role per workspace

### 3.2 — Shared Mailbox
- Mekanisme message passing antar agent (via MCP tool: `send_message`, `read_messages`)
- Contoh: agent `builder` selesai, kirim pesan ke `reviewer` "siap direview, worktree X"
- **Deliverable:** agent A bisa "manggil" agent B lewat mailbox, log-nya kelihatan di UI

### 3.3 — Auto-Dispatch
- Coordinator role bisa otomatis assign task baru ke workspace yang nganggur berdasarkan role-matching
- **Deliverable:** task masuk ke queue → otomatis ke-assign ke workspace `builder` yang idle

### 3.4 — Review & Merge Workflow
- Reviewer role otomatis dapat notifikasi kalau ada worktree berstatus `in-review`
- Approve dari UI → trigger merge branch
- **Deliverable:** alur end-to-end: task dibuat → builder kerja → reviewer approve → merge, minim intervensi manual

---

## 5. Data Model (ringkas)

```
Workspace { id, name, repoPath, branch, agentType, role, status }
Task { id, title, description, acceptanceCriteria, status, workspaceId }
Message { id, fromWorkspaceId, toWorkspaceId, content, timestamp }
```

## 6. Tech Stack Summary

| Layer | Tech |
|---|---|
| Desktop shell | Tauri (Rust) |
| Terminal render | xterm.js |
| PTY spawn | `portable-pty` (Rust crate) |
| Frontend | React + TypeScript + Tailwind |
| Shared state (Phase 2-3) | Node.js MCP server + SQLite |
| Git ops | `git2` (Rust) atau shell-out ke `git` CLI |

## 7. Success Metrics

- Bisa jalanin ≥4 workspace paralel tanpa lag di UI
- Setup workspace baru < 10 detik dari klik sampai agent siap
- Zero manual git worktree command dibutuhkan
- (Phase 3) End-to-end task lifecycle tanpa kamu manual assign

## 8. Open Questions

1. Auth: reuse login CLI existing (Claude Code / OpenCode punya auth sendiri) — perlu handle apa kalau token expired di tengah sesi?
2. Cross-platform priority: Mac dulu (seperti Conductor/BridgeMind) atau langsung cross-platform sejak awal?
3. Nama produk final — "Alur" masih working name
4. Lisensi open-source: MIT vs Apache 2.0?

## 9. Rough Milestones

- **M1:** Phase 1.1–1.3 (terminal shell + multi-pane jalan) — MVP internal
- **M2:** Phase 1.4–1.5 (agent picker + diff viewer) — usable daily driver
- **M3:** Phase 2 lengkap (shared task layer) — v0.2 public alpha
- **M4:** Phase 3 lengkap (swarm orchestration) — v1.0 public release

---

## 10. Implementation Backlog

Checkbox list for AI/dev execution. **Commit and push after each completed flow** (only if build/run is green — no push while broken).

### Workflow rules
- [x] Commit + push only when compile/smoke OK
- [x] Do not push with known errors/bugs
- [x] Restore/keep this PRD in repo across scaffolds

### Phase 0 — Prerequisites
- [x] Install Rust toolchain (rustup)
- [x] Verify Node + pnpm + Git
- [x] Remote: `https://github.com/anandaahmd13/alur`

### Phase 1 — Terminal Shell (Foundation)

#### 1.0 Scaffold
- [x] Tauri 2 + React + TypeScript + Vite + pnpm
- [x] Tailwind CSS
- [x] App shell (sidebar + main + dark UI)
- [x] README + `.gitignore`

#### 1.1 Single Pane MVP
- [x] Rust `portable-pty` session manager
- [x] Tauri commands: create / write / resize / kill PTY
- [x] Stream PTY output via events → frontend
- [x] xterm.js pane + FitAddon
- [x] Open project folder (git repo dialog)
- [x] Spawn agent CLI in workspace cwd (default OpenCode)

#### 1.2 Workspace & Git Worktree
- [x] Sidebar workspace list
- [x] Create workspace → `git worktree add` + branch `alur/<name>`
- [x] Worktree path: `{repoParent}/.alur/{repoName}/{workspaceName}`
- [x] Archive workspace
- [x] Delete workspace (remove worktree + branch)
- [x] Persist projects/workspaces to local state JSON

#### 1.3 Multi-Pane Grid
- [x] Grid layout (1 / 2 / 3 columns)
- [x] Independent panes (focus, scroll, resize → PTY resize)
- [x] Status indicator per pane (idle / running / exited / error)
- [x] Start / Stop agent per pane

#### 1.4 Agent Picker
- [x] Per-workspace dropdown: OpenCode | Claude Code
- [x] Detect binary availability (`where` / `which`)
- [x] Windows: spawn via `cmd /C` for npm `.cmd` shims
- [ ] Optional agent args/model flags in settings (reuse CLI auth; no API keys in Alur)
- [x] Surface auth/token-expired UX (defer to CLI; show exit/error clearly)

#### 1.5 Diff Viewer
- [x] Git status + per-file patch for workspace worktree
- [x] Diff panel UI (file list + highlighted unified diff)
- [x] Copy branch name
- [x] Suggest `gh pr create --head <branch>`
- [x] Optional: open worktree in OS file manager
- [x] Optional: basic merge into base branch from UI (guardrails) — via Approve & merge (Phase 3.4)

#### Phase 1 polish / hardening
- [x] Interactive smoke: 4 workspaces parallel without UI freeze (manual: `pnpm tauri dev`)
- [x] Create workspace → agent ready < ~10s (manual verify)
- [ ] Needs-input status heuristic (optional)
- [x] Batch/throttle PTY event rendering under load
- [ ] Cross-platform smoke (Windows done in dev; Mac + Linux)
- [x] License file (MIT)

### Phase 2 — Shared Context (MCP Server)

#### 2.1 Local MCP server skeleton
- [x] Package: Node.js/TypeScript MCP server (`packages/mcp-server`)
- [x] SQLite storage (local file, shared `alur.db`)
- [x] Tools: `list_tasks`, `create_task`, `claim_task`, `update_task_status`
- [x] Manual connect docs for Claude Code / OpenCode

#### 2.2 Task lifecycle
- [x] Status: `todo → in-progress → in-review → done`
- [x] Fields: title, description, acceptance criteria, assigned workspace
- [x] Create/edit tasks from Alur UI
- [x] Agent can claim + update status via MCP

#### 2.3 Auto-registration per workspace
- [x] On workspace create, auto-wire MCP config for that worktree
- [x] Scope tasks per project / workspace (`project_id` / `workspace_id` env)
- [x] No manual MCP setup for new workspaces (re-register button available)

#### 2.4 Project knowledge store
- [x] Shared notes/context store (SQLite)
- [x] MCP tools: read/write/query knowledge
- [x] Agents can fetch acceptance criteria / project notes without paste

### Phase 3 — Orchestration (Swarm)

#### 3.1 Roles
- [x] Roles: `builder`, `reviewer`, `scout`, `coordinator`
- [x] Assign role per workspace (UI)
- [x] Persist role on workspace model

#### 3.2 Shared mailbox
- [x] MCP tools: `send_message`, `read_messages`
- [x] Message log visible in Alur UI
- [x] Builder → reviewer handoff example works E2E

#### 3.3 Auto-dispatch
- [x] Queue of unassigned tasks
- [x] Assign idle workspace by role match
- [x] Coordinator path (auto or semi-auto) — Dispatch button

#### 3.4 Review & merge workflow
- [x] Notify reviewer when task/worktree `in-review`
- [x] Approve from UI
- [x] Trigger merge (or PR) with safety checks
- [x] E2E: create task → build → review → merge, minimal manual steps

### Post-v1 / roadmap (not Phase 1–3)
- [x] Codex CLI support (PATH spawn + picker; deep integration later)
- [ ] Cursor CLI support
- [ ] Final product name (if not Alur)
- [x] Public alpha packaging docs + release notes (`RELEASE.md`, `CHANGELOG.md`)
- [x] CI (frontend/MCP + Rust check/test)
- [x] Merge safety preflight (dirty tree / in-progress merge / conflict probe)
