# @alur/mcp-server

Local MCP server for Alur shared context (Phase 2).

## Tools

| Tool | Description |
|------|-------------|
| `list_tasks` | List tasks (filter project/status/workspace) |
| `create_task` | Create task |
| `claim_task` | Claim task for a workspace → `in_progress` |
| `update_task_status` | `todo` → `in_progress` → `in_review` → `done` |
| `get_task` | Get task by id |
| `list_knowledge` | List project notes |
| `get_knowledge` | Get note by key |
| `upsert_knowledge` | Create/update note |
| `search_knowledge` | Search notes |
| `send_message` | Mailbox send (to workspace or broadcast) |
| `read_messages` | List mailbox messages |
| `mark_message_read` | Mark message read |

## Storage

SQLite via Node `node:sqlite` (Node 22+).

Default path (matches Tauri `dirs::data_dir()`):

- Windows: `%APPDATA%\com.alur.app\alur.db` (Roaming)
- macOS: `~/Library/Application Support/com.alur.app/alur.db`
- Linux: `~/.local/share/com.alur.app/alur.db`
- Override: `ALUR_DB_PATH`

## Run

```bash
pnpm install
pnpm --filter @alur/mcp-server build
pnpm --filter @alur/mcp-server start
```

Dev (stdio MCP):

```bash
pnpm --filter @alur/mcp-server dev
```

## Manual connect (Claude Code / OpenCode)

Add an MCP server entry pointing at this package. Example OpenCode / Claude-style config:

```json
{
  "mcpServers": {
    "alur": {
      "command": "node",
      "args": ["C:/path/to/alur/packages/mcp-server/dist/index.js"],
      "env": {
        "ALUR_DB_PATH": "C:/path/to/shared/alur.db"
      }
    }
  }
}
```

Or without build:

```json
{
  "mcpServers": {
    "alur": {
      "command": "pnpm",
      "args": ["--dir", "C:/path/to/alur/packages/mcp-server", "dev"],
      "env": {
        "ALUR_PROJECT_ID": "your-project-id"
      }
    }
  }
}
```

Agents should pass `project_id` (Alur project id) when creating/listing tasks.
