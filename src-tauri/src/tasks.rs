use crate::models::{CreateTaskRequest, Task, TaskStatus, UpdateTaskRequest};
use anyhow::{anyhow, bail, Context, Result};
use chrono::Utc;
use parking_lot::Mutex;
use rusqlite::{params, Connection, OptionalExtension};
use std::path::PathBuf;
use uuid::Uuid;

pub struct TaskStore {
    conn: Mutex<Connection>,
}

impl TaskStore {
    pub fn open() -> Result<Self> {
        let path = shared_db_path()?;
        Self::open_at(&path)
    }

    pub fn open_at(path: &std::path::Path) -> Result<Self> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(path)
            .with_context(|| format!("open sqlite {}", path.display()))?;
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA foreign_keys = ON;",
        )?;
        let store = Self {
            conn: Mutex::new(conn),
        };
        store.migrate()?;
        Ok(store)
    }

    fn migrate(&self) -> Result<()> {
        let conn = self.conn.lock();
        conn.execute_batch(
            r#"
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
            "#,
        )?;
        Ok(())
    }

    pub fn list_tasks(
        &self,
        project_id: Option<&str>,
        status: Option<&TaskStatus>,
    ) -> Result<Vec<Task>> {
        let conn = self.conn.lock();
        let mut sql = String::from(
            "SELECT id, project_id, title, description, acceptance_criteria, status,
                    workspace_id, claimed_by, created_at, updated_at
             FROM tasks WHERE 1=1",
        );
        let mut values: Vec<String> = Vec::new();
        if let Some(pid) = project_id {
            sql.push_str(" AND project_id = ?");
            values.push(pid.to_string());
        }
        if let Some(st) = status {
            sql.push_str(" AND status = ?");
            values.push(status_to_db(st).to_string());
        }
        sql.push_str(" ORDER BY updated_at DESC, created_at DESC");

        let mut stmt = conn.prepare(&sql)?;
        let params_ref: Vec<&dyn rusqlite::ToSql> = values
            .iter()
            .map(|v| v as &dyn rusqlite::ToSql)
            .collect();
        let rows = stmt
            .query_map(params_ref.as_slice(), map_task_row)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn create_task(&self, req: CreateTaskRequest) -> Result<Task> {
        let title = req.title.trim();
        if title.is_empty() {
            bail!("Task title is required");
        }
        let id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        let status = req.status.unwrap_or(TaskStatus::Todo);
        {
            let conn = self.conn.lock();
            conn.execute(
                r#"INSERT INTO tasks (
                    id, project_id, title, description, acceptance_criteria,
                    status, workspace_id, claimed_by, created_at, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, NULL, ?8, ?9)"#,
                params![
                    id,
                    req.project_id,
                    title,
                    req.description.unwrap_or_default(),
                    req.acceptance_criteria.unwrap_or_default(),
                    status_to_db(&status),
                    req.workspace_id,
                    now,
                    now,
                ],
            )?;
        }
        self.get_task(&id)?
            .ok_or_else(|| anyhow!("task missing after insert"))
    }

    pub fn update_task(&self, req: UpdateTaskRequest) -> Result<Task> {
        let existing = self
            .get_task(&req.id)?
            .ok_or_else(|| anyhow!("Task not found"))?;

        let title = req
            .title
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(existing.title.as_str())
            .to_string();
        let description = req
            .description
            .unwrap_or_else(|| existing.description.clone());
        let acceptance = req
            .acceptance_criteria
            .unwrap_or_else(|| existing.acceptance_criteria.clone());
        let status_changed = req.status.is_some();
        let status = req.status.unwrap_or_else(|| existing.status.clone());
        if status_changed {
            assert_transition(&existing.status, &status)?;
        }
        let workspace_id = if req.clear_workspace {
            None
        } else if req.workspace_id.is_some() {
            req.workspace_id
        } else {
            existing.workspace_id.clone()
        };
        let now = Utc::now().to_rfc3339();

        {
            let conn = self.conn.lock();
            conn.execute(
                r#"UPDATE tasks SET
                    title = ?1,
                    description = ?2,
                    acceptance_criteria = ?3,
                    status = ?4,
                    workspace_id = ?5,
                    updated_at = ?6
                 WHERE id = ?7"#,
                params![
                    title,
                    description,
                    acceptance,
                    status_to_db(&status),
                    workspace_id,
                    now,
                    req.id,
                ],
            )?;
        }
        self.get_task(&req.id)?
            .ok_or_else(|| anyhow!("task missing after update"))
    }

    pub fn get_task(&self, id: &str) -> Result<Option<Task>> {
        let conn = self.conn.lock();
        let row = conn
            .query_row(
                r#"SELECT id, project_id, title, description, acceptance_criteria, status,
                          workspace_id, claimed_by, created_at, updated_at
                   FROM tasks WHERE id = ?1"#,
                params![id],
                map_task_row,
            )
            .optional()?;
        Ok(row)
    }

    pub fn list_knowledge(&self, project_id: &str) -> Result<Vec<crate::models::KnowledgeEntry>> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare(
            r#"SELECT id, project_id, key, content, created_at, updated_at
               FROM knowledge WHERE project_id = ?1 ORDER BY key ASC"#,
        )?;
        let rows = stmt
            .query_map(params![project_id], map_knowledge_row)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn upsert_knowledge(
        &self,
        project_id: &str,
        key: &str,
        content: &str,
    ) -> Result<crate::models::KnowledgeEntry> {
        let key = key.trim();
        if key.is_empty() {
            bail!("Knowledge key is required");
        }
        let now = Utc::now().to_rfc3339();
        let conn = self.conn.lock();
        let existing: Option<String> = conn
            .query_row(
                "SELECT id FROM knowledge WHERE project_id = ?1 AND key = ?2",
                params![project_id, key],
                |r| r.get(0),
            )
            .optional()?;

        let id = if let Some(id) = existing {
            conn.execute(
                "UPDATE knowledge SET content = ?1, updated_at = ?2 WHERE id = ?3",
                params![content, now, id],
            )?;
            id
        } else {
            let id = Uuid::new_v4().to_string();
            conn.execute(
                r#"INSERT INTO knowledge (id, project_id, key, content, created_at, updated_at)
                   VALUES (?1, ?2, ?3, ?4, ?5, ?6)"#,
                params![id, project_id, key, content, now, now],
            )?;
            id
        };

        conn.query_row(
            r#"SELECT id, project_id, key, content, created_at, updated_at
               FROM knowledge WHERE id = ?1"#,
            params![id],
            map_knowledge_row,
        )
        .map_err(Into::into)
    }

    pub fn send_message(
        &self,
        project_id: &str,
        from_workspace_id: &str,
        to_workspace_id: Option<&str>,
        content: &str,
    ) -> Result<crate::models::AgentMessage> {
        let content = content.trim();
        if content.is_empty() {
            bail!("Message content is required");
        }
        let id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        {
            let conn = self.conn.lock();
            conn.execute(
                r#"INSERT INTO messages (
                    id, project_id, from_workspace_id, to_workspace_id, content, read, created_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6)"#,
                params![
                    id,
                    project_id,
                    from_workspace_id,
                    to_workspace_id,
                    content,
                    now
                ],
            )?;
        }
        self.get_message(&id)?
            .ok_or_else(|| anyhow!("message missing after insert"))
    }

    pub fn list_messages(
        &self,
        project_id: &str,
        workspace_id: Option<&str>,
        unread_only: bool,
    ) -> Result<Vec<crate::models::AgentMessage>> {
        let conn = self.conn.lock();
        let mut sql = String::from(
            "SELECT id, project_id, from_workspace_id, to_workspace_id, content, read, created_at
             FROM messages WHERE project_id = ?1",
        );
        let mut values: Vec<String> = vec![project_id.to_string()];
        if let Some(ws) = workspace_id {
            sql.push_str(" AND (to_workspace_id IS NULL OR to_workspace_id = ?)");
            values.push(ws.to_string());
        }
        if unread_only {
            sql.push_str(" AND read = 0");
        }
        sql.push_str(" ORDER BY created_at DESC LIMIT 200");

        let mut stmt = conn.prepare(&sql)?;
        let params_ref: Vec<&dyn rusqlite::ToSql> = values
            .iter()
            .map(|v| v as &dyn rusqlite::ToSql)
            .collect();
        let rows = stmt
            .query_map(params_ref.as_slice(), map_message_row)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn mark_message_read(&self, id: &str) -> Result<crate::models::AgentMessage> {
        {
            let conn = self.conn.lock();
            let n = conn.execute("UPDATE messages SET read = 1 WHERE id = ?1", params![id])?;
            if n == 0 {
                bail!("Message not found");
            }
        }
        self.get_message(id)?
            .ok_or_else(|| anyhow!("message missing"))
    }

    pub fn get_message(&self, id: &str) -> Result<Option<crate::models::AgentMessage>> {
        let conn = self.conn.lock();
        let row = conn
            .query_row(
                r#"SELECT id, project_id, from_workspace_id, to_workspace_id, content, read, created_at
                   FROM messages WHERE id = ?1"#,
                params![id],
                map_message_row,
            )
            .optional()?;
        Ok(row)
    }
}

pub fn shared_db_path() -> Result<PathBuf> {
    if let Ok(p) = std::env::var("ALUR_DB_PATH") {
        return Ok(PathBuf::from(p));
    }
    let base = dirs::data_dir().context("data dir not found")?;
    Ok(base.join("com.alur.app").join("alur.db"))
}

fn status_to_db(status: &TaskStatus) -> &'static str {
    match status {
        TaskStatus::Todo => "todo",
        TaskStatus::InProgress => "in_progress",
        TaskStatus::InReview => "in_review",
        TaskStatus::Done => "done",
    }
}

fn assert_transition(from: &TaskStatus, to: &TaskStatus) -> Result<()> {
    let ok = matches!(
        (from, to),
        (TaskStatus::Todo, TaskStatus::Todo)
            | (TaskStatus::Todo, TaskStatus::InProgress)
            | (TaskStatus::InProgress, TaskStatus::InProgress)
            | (TaskStatus::InProgress, TaskStatus::InReview)
            | (TaskStatus::InProgress, TaskStatus::Todo)
            | (TaskStatus::InReview, TaskStatus::InReview)
            | (TaskStatus::InReview, TaskStatus::Done)
            | (TaskStatus::InReview, TaskStatus::InProgress)
            | (TaskStatus::Done, TaskStatus::Done)
            | (TaskStatus::Done, TaskStatus::Todo)
    );
    if !ok {
        bail!("Invalid status transition: {:?} → {:?}", from, to);
    }
    Ok(())
}

fn map_task_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Task> {
    let status_raw: String = row.get(5)?;
    let status = match status_raw.as_str() {
        "todo" => TaskStatus::Todo,
        "in_progress" => TaskStatus::InProgress,
        "in_review" => TaskStatus::InReview,
        "done" => TaskStatus::Done,
        other => {
            return Err(rusqlite::Error::InvalidColumnType(
                5,
                format!("status:{other}"),
                rusqlite::types::Type::Text,
            ));
        }
    };
    Ok(Task {
        id: row.get(0)?,
        project_id: row.get(1)?,
        title: row.get(2)?,
        description: row.get(3)?,
        acceptance_criteria: row.get(4)?,
        status,
        workspace_id: row.get(6)?,
        claimed_by: row.get(7)?,
        created_at: row.get(8)?,
        updated_at: row.get(9)?,
    })
}

fn map_knowledge_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<crate::models::KnowledgeEntry> {
    Ok(crate::models::KnowledgeEntry {
        id: row.get(0)?,
        project_id: row.get(1)?,
        key: row.get(2)?,
        content: row.get(3)?,
        created_at: row.get(4)?,
        updated_at: row.get(5)?,
    })
}

fn map_message_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<crate::models::AgentMessage> {
    let read_i: i64 = row.get(5)?;
    Ok(crate::models::AgentMessage {
        id: row.get(0)?,
        project_id: row.get(1)?,
        from_workspace_id: row.get(2)?,
        to_workspace_id: row.get(3)?,
        content: row.get(4)?,
        read: read_i != 0,
        created_at: row.get(6)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn tmp_db() -> PathBuf {
        let n = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!("alur-task-test-{n}.db"))
    }

    #[test]
    fn task_lifecycle_and_knowledge() {
        let path = tmp_db();
        let store = TaskStore::open_at(&path).expect("open");
        let task = store
            .create_task(CreateTaskRequest {
                project_id: "p1".into(),
                title: "Test".into(),
                description: Some("d".into()),
                acceptance_criteria: Some("ok".into()),
                status: None,
                workspace_id: None,
            })
            .expect("create");
        assert_eq!(task.status, TaskStatus::Todo);

        let updated = store
            .update_task(UpdateTaskRequest {
                id: task.id.clone(),
                title: None,
                description: None,
                acceptance_criteria: None,
                status: Some(TaskStatus::InProgress),
                workspace_id: Some("ws1".into()),
                clear_workspace: false,
            })
            .expect("progress");
        assert_eq!(updated.status, TaskStatus::InProgress);
        assert_eq!(updated.workspace_id.as_deref(), Some("ws1"));

        let bad = store.update_task(UpdateTaskRequest {
            id: task.id.clone(),
            title: None,
            description: None,
            acceptance_criteria: None,
            status: Some(TaskStatus::Done),
            workspace_id: None,
            clear_workspace: false,
        });
        assert!(bad.is_err(), "skip in_review should fail");

        store
            .update_task(UpdateTaskRequest {
                id: task.id.clone(),
                title: None,
                description: None,
                acceptance_criteria: None,
                status: Some(TaskStatus::InReview),
                workspace_id: None,
                clear_workspace: false,
            })
            .expect("review");
        store
            .update_task(UpdateTaskRequest {
                id: task.id.clone(),
                title: None,
                description: None,
                acceptance_criteria: None,
                status: Some(TaskStatus::Done),
                workspace_id: None,
                clear_workspace: false,
            })
            .expect("done");

        let k = store
            .upsert_knowledge("p1", "arch", "hexagonal")
            .expect("knowledge");
        assert_eq!(k.key, "arch");
        let list = store.list_knowledge("p1").expect("list k");
        assert_eq!(list.len(), 1);

        let msg = store
            .send_message("p1", "ws1", Some("ws2"), "hello reviewer")
            .expect("msg");
        assert!(!msg.read);
        let inbox = store
            .list_messages("p1", Some("ws2"), false)
            .expect("inbox");
        assert!(!inbox.is_empty());
        store.mark_message_read(&msg.id).expect("read");

        let empty = store.create_task(CreateTaskRequest {
            project_id: "p1".into(),
            title: "   ".into(),
            description: None,
            acceptance_criteria: None,
            status: None,
            workspace_id: None,
        });
        assert!(empty.is_err());

        let _ = std::fs::remove_file(&path);
        let _ = std::fs::remove_file(format!("{}-wal", path.display()));
        let _ = std::fs::remove_file(format!("{}-shm", path.display()));
    }

    #[test]
    fn shared_db_path_uses_data_dir() {
        std::env::remove_var("ALUR_DB_PATH");
        let p = shared_db_path().expect("path");
        assert!(p.ends_with(std::path::Path::new("com.alur.app").join("alur.db")));
    }
}
