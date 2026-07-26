import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export type TaskStatus = "todo" | "in_progress" | "in_review" | "done";

export interface Task {
  id: string;
  projectId: string;
  title: string;
  description: string;
  acceptanceCriteria: string;
  status: TaskStatus;
  workspaceId: string | null;
  claimedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeEntry {
  id: string;
  projectId: string;
  key: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentMessage {
  id: string;
  projectId: string;
  fromWorkspaceId: string;
  toWorkspaceId: string | null;
  content: string;
  read: boolean;
  createdAt: string;
}

export class AlurDb {
  private db: DatabaseSync;

  constructor(dbPath: string) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.migrate();
  }

  private migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        acceptance_criteria TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'todo',
        workspace_id TEXT,
        claimed_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);
      CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);

      CREATE TABLE IF NOT EXISTS knowledge (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        key TEXT NOT NULL,
        content TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(project_id, key)
      );

      CREATE INDEX IF NOT EXISTS idx_knowledge_project ON knowledge(project_id);

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        from_workspace_id TEXT NOT NULL,
        to_workspace_id TEXT,
        content TEXT NOT NULL,
        read INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_messages_project ON messages(project_id);
      CREATE INDEX IF NOT EXISTS idx_messages_to ON messages(to_workspace_id);
    `);
  }

  close() {
    this.db.close();
  }

  listTasks(opts: {
    projectId?: string;
    status?: TaskStatus;
    workspaceId?: string;
  }): Task[] {
    const clauses: string[] = [];
    const params: (string | null)[] = [];
    if (opts.projectId) {
      clauses.push("project_id = ?");
      params.push(opts.projectId);
    }
    if (opts.status) {
      clauses.push("status = ?");
      params.push(opts.status);
    }
    if (opts.workspaceId) {
      clauses.push("workspace_id = ?");
      params.push(opts.workspaceId);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = this.db
      .prepare(
        `SELECT * FROM tasks ${where} ORDER BY updated_at DESC, created_at DESC`,
      )
      .all(...params) as Record<string, unknown>[];
    return rows.map(mapTask);
  }

  getTask(id: string): Task | null {
    const row = this.db
      .prepare("SELECT * FROM tasks WHERE id = ?")
      .get(id) as Record<string, unknown> | undefined;
    return row ? mapTask(row) : null;
  }

  createTask(input: {
    id: string;
    projectId: string;
    title: string;
    description?: string;
    acceptanceCriteria?: string;
    status?: TaskStatus;
    workspaceId?: string | null;
  }): Task {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO tasks (
          id, project_id, title, description, acceptance_criteria,
          status, workspace_id, claimed_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
      )
      .run(
        input.id,
        input.projectId,
        input.title,
        input.description ?? "",
        input.acceptanceCriteria ?? "",
        input.status ?? "todo",
        input.workspaceId ?? null,
        now,
        now,
      );
    return this.getTask(input.id)!;
  }

  claimTask(id: string, workspaceId: string, claimedBy?: string): Task {
    const task = this.getTask(id);
    if (!task) throw new Error(`Task not found: ${id}`);
    if (task.status === "done") {
      throw new Error("Cannot claim a done task");
    }
    if (
      task.workspaceId &&
      task.workspaceId !== workspaceId &&
      task.status !== "todo"
    ) {
      throw new Error(
        `Task already claimed by workspace ${task.workspaceId}`,
      );
    }
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE tasks
         SET workspace_id = ?, claimed_by = ?, status = 'in_progress', updated_at = ?
         WHERE id = ?`,
      )
      .run(workspaceId, claimedBy ?? workspaceId, now, id);
    return this.getTask(id)!;
  }

  updateTaskStatus(
    id: string,
    status: TaskStatus,
    workspaceId?: string,
  ): Task {
    const task = this.getTask(id);
    if (!task) throw new Error(`Task not found: ${id}`);
    assertTransition(task.status, status);
    const now = new Date().toISOString();
    if (workspaceId) {
      this.db
        .prepare(
          `UPDATE tasks SET status = ?, workspace_id = COALESCE(workspace_id, ?), updated_at = ? WHERE id = ?`,
        )
        .run(status, workspaceId, now, id);
    } else {
      this.db
        .prepare(`UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?`)
        .run(status, now, id);
    }
    return this.getTask(id)!;
  }

  updateTask(
    id: string,
    patch: {
      title?: string;
      description?: string;
      acceptanceCriteria?: string;
      workspaceId?: string | null;
    },
  ): Task {
    const task = this.getTask(id);
    if (!task) throw new Error(`Task not found: ${id}`);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE tasks SET
          title = ?,
          description = ?,
          acceptance_criteria = ?,
          workspace_id = ?,
          updated_at = ?
         WHERE id = ?`,
      )
      .run(
        patch.title ?? task.title,
        patch.description ?? task.description,
        patch.acceptanceCriteria ?? task.acceptanceCriteria,
        patch.workspaceId !== undefined ? patch.workspaceId : task.workspaceId,
        now,
        id,
      );
    return this.getTask(id)!;
  }

  listKnowledge(projectId: string): KnowledgeEntry[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM knowledge WHERE project_id = ? ORDER BY key ASC`,
      )
      .all(projectId) as Record<string, unknown>[];
    return rows.map(mapKnowledge);
  }

  getKnowledge(projectId: string, key: string): KnowledgeEntry | null {
    const row = this.db
      .prepare(`SELECT * FROM knowledge WHERE project_id = ? AND key = ?`)
      .get(projectId, key) as Record<string, unknown> | undefined;
    return row ? mapKnowledge(row) : null;
  }

  upsertKnowledge(input: {
    id: string;
    projectId: string;
    key: string;
    content: string;
  }): KnowledgeEntry {
    const now = new Date().toISOString();
    const existing = this.getKnowledge(input.projectId, input.key);
    if (existing) {
      this.db
        .prepare(
          `UPDATE knowledge SET content = ?, updated_at = ? WHERE id = ?`,
        )
        .run(input.content, now, existing.id);
      return this.getKnowledge(input.projectId, input.key)!;
    }
    this.db
      .prepare(
        `INSERT INTO knowledge (id, project_id, key, content, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.projectId,
        input.key,
        input.content,
        now,
        now,
      );
    return this.getKnowledge(input.projectId, input.key)!;
  }

  searchKnowledge(projectId: string, query: string): KnowledgeEntry[] {
    const q = `%${query.toLowerCase()}%`;
    const rows = this.db
      .prepare(
        `SELECT * FROM knowledge
         WHERE project_id = ?
           AND (lower(key) LIKE ? OR lower(content) LIKE ?)
         ORDER BY key ASC`,
      )
      .all(projectId, q, q) as Record<string, unknown>[];
    return rows.map(mapKnowledge);
  }

  sendMessage(input: {
    id: string;
    projectId: string;
    fromWorkspaceId: string;
    toWorkspaceId?: string | null;
    content: string;
  }): AgentMessage {
    const content = input.content.trim();
    if (!content) throw new Error("Message content is required");
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO messages (
          id, project_id, from_workspace_id, to_workspace_id, content, read, created_at
        ) VALUES (?, ?, ?, ?, ?, 0, ?)`,
      )
      .run(
        input.id,
        input.projectId,
        input.fromWorkspaceId,
        input.toWorkspaceId ?? null,
        content,
        now,
      );
    return this.getMessage(input.id)!;
  }

  getMessage(id: string): AgentMessage | null {
    const row = this.db
      .prepare("SELECT * FROM messages WHERE id = ?")
      .get(id) as Record<string, unknown> | undefined;
    return row ? mapMessage(row) : null;
  }

  listMessages(opts: {
    projectId: string;
    workspaceId?: string;
    unreadOnly?: boolean;
  }): AgentMessage[] {
    const clauses = ["project_id = ?"];
    const params: (string | number)[] = [opts.projectId];
    if (opts.workspaceId) {
      clauses.push("(to_workspace_id IS NULL OR to_workspace_id = ?)");
      params.push(opts.workspaceId);
    }
    if (opts.unreadOnly) {
      clauses.push("read = 0");
    }
    const rows = this.db
      .prepare(
        `SELECT * FROM messages WHERE ${clauses.join(" AND ")}
         ORDER BY created_at DESC LIMIT 200`,
      )
      .all(...params) as Record<string, unknown>[];
    return rows.map(mapMessage);
  }

  markMessageRead(id: string): AgentMessage {
    const n = this.db
      .prepare("UPDATE messages SET read = 1 WHERE id = ?")
      .run(id);
    if (n.changes === 0) throw new Error(`Message not found: ${id}`);
    return this.getMessage(id)!;
  }
}

function mapTask(row: Record<string, unknown>): Task {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    title: String(row.title),
    description: String(row.description ?? ""),
    acceptanceCriteria: String(row.acceptance_criteria ?? ""),
    status: row.status as TaskStatus,
    workspaceId: row.workspace_id == null ? null : String(row.workspace_id),
    claimedBy: row.claimed_by == null ? null : String(row.claimed_by),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapKnowledge(row: Record<string, unknown>): KnowledgeEntry {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    key: String(row.key),
    content: String(row.content ?? ""),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapMessage(row: Record<string, unknown>): AgentMessage {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    fromWorkspaceId: String(row.from_workspace_id),
    toWorkspaceId:
      row.to_workspace_id == null ? null : String(row.to_workspace_id),
    content: String(row.content ?? ""),
    read: Number(row.read) !== 0,
    createdAt: String(row.created_at),
  };
}

const ALLOWED: Record<TaskStatus, TaskStatus[]> = {
  todo: ["todo", "in_progress"],
  in_progress: ["in_progress", "in_review", "todo"],
  in_review: ["in_review", "done", "in_progress"],
  done: ["done", "todo"],
};

function assertTransition(from: TaskStatus, to: TaskStatus) {
  if (!ALLOWED[from]?.includes(to)) {
    throw new Error(`Invalid status transition: ${from} → ${to}`);
  }
}

export function defaultDbPath(): string {
  if (process.env.ALUR_DB_PATH) return process.env.ALUR_DB_PATH;
  // Match Rust `dirs::data_dir()`:
  // - Windows: %APPDATA% (Roaming)
  // - Linux: $XDG_DATA_HOME or ~/.local/share
  // - macOS: ~/Library/Application Support
  const base =
    process.env.APPDATA ||
    process.env.XDG_DATA_HOME ||
    (process.platform === "darwin"
      ? path.join(
          process.env.HOME || process.env.USERPROFILE || ".",
          "Library",
          "Application Support",
        )
      : path.join(
          process.env.HOME || process.env.USERPROFILE || ".",
          ".local",
          "share",
        )) ||
    process.env.LOCALAPPDATA;
  if (!base) {
    return path.join(".", "com.alur.app", "alur.db");
  }
  return path.join(base, "com.alur.app", "alur.db");
}
