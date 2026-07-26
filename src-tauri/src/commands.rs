use crate::git;
use crate::mcp_config;
use crate::models::*;
use crate::pty::PtyManager;
use crate::store::StateStore;
use crate::tasks::{shared_db_path, TaskStore};
use chrono::Utc;
use std::path::Path;
use std::sync::Arc;
use tauri::{AppHandle, State};
use uuid::Uuid;

pub struct AppData {
    pub store: StateStore,
    pub pty: Arc<PtyManager>,
    pub tasks: Arc<TaskStore>,
}

#[tauri::command]
pub fn get_app_state(data: State<'_, AppData>) -> Result<AppState, String> {
    Ok(data.store.snapshot())
}

#[tauri::command]
pub fn open_project(data: State<'_, AppData>, path: String) -> Result<Project, String> {
    let repo = Path::new(&path);
    if !repo.exists() {
        return Err("Path does not exist".into());
    }
    if !git::is_git_repo(repo) {
        return Err("Selected folder is not a git repository".into());
    }

    let canonical = std::fs::canonicalize(repo)
        .map_err(|e| e.to_string())?
        .to_string_lossy()
        .trim_start_matches(r"\\?\")
        .to_string();

    data.store
        .update(|state| {
            if let Some(existing) = state
                .projects
                .iter()
                .find(|p| paths_equal(&p.repo_path, &canonical))
            {
                state.active_project_id = Some(existing.id.clone());
                return existing.clone();
            }

            let project = Project {
                id: Uuid::new_v4().to_string(),
                name: git::repo_name(Path::new(&canonical)),
                repo_path: canonical.clone(),
                created_at: Utc::now(),
            };
            state.active_project_id = Some(project.id.clone());
            state.projects.push(project.clone());
            project
        })
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_active_project(data: State<'_, AppData>, project_id: String) -> Result<(), String> {
    data.store
        .update(|state| {
            if state.projects.iter().any(|p| p.id == project_id) {
                state.active_project_id = Some(project_id);
            }
        })
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_workspace(
    data: State<'_, AppData>,
    req: CreateWorkspaceRequest,
) -> Result<Workspace, String> {
    let project = data
        .store
        .with(|s| s.projects.iter().find(|p| p.id == req.project_id).cloned())
        .ok_or_else(|| "Project not found".to_string())?;

    let name = req.name.trim();
    if name.is_empty() {
        return Err("Workspace name is required".into());
    }

    let branch = git::branch_name(name);
    let agent_type = req.agent_type.unwrap_or_default();
    let role = req.role.unwrap_or_default();
    let worktree_path = git::create_worktree(
        Path::new(&project.repo_path),
        name,
        &branch,
        req.base_ref.as_deref(),
    )
    .map_err(|e| e.to_string())?;

    let mut workspace = Workspace {
        id: Uuid::new_v4().to_string(),
        project_id: project.id.clone(),
        name: name.to_string(),
        branch,
        worktree_path: worktree_path.to_string_lossy().to_string(),
        agent_type,
        role,
        status: WorkspaceStatus::Idle,
        session_id: None,
        last_error: None,
        created_at: Utc::now(),
        archived: false,
    };

    if let Err(e) = mcp_config::write_workspace_mcp_config(&project, &workspace) {
        // Non-fatal: workspace still usable; surface warning in last_error.
        workspace.last_error = Some(format!("MCP auto-config skipped: {e}"));
    }

    data.store
        .update(|state| {
            state.workspaces.push(workspace.clone());
        })
        .map_err(|e| e.to_string())?;

    Ok(workspace)
}

#[tauri::command]
pub fn register_workspace_mcp(
    data: State<'_, AppData>,
    workspace_id: String,
) -> Result<String, String> {
    let (project, workspace) = data
        .store
        .with(|state| {
            state
                .workspaces
                .iter()
                .find(|w| w.id == workspace_id)
                .and_then(|ws| {
                    state
                        .projects
                        .iter()
                        .find(|p| p.id == ws.project_id)
                        .map(|p| (p.clone(), ws.clone()))
                })
        })
        .ok_or_else(|| "Workspace not found".to_string())?;

    let path = mcp_config::write_workspace_mcp_config(&project, &workspace)
        .map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn mcp_server_status() -> Result<McpServerStatus, String> {
    match mcp_config::resolve_mcp_entry() {
        Ok(path) => Ok(McpServerStatus {
            ready: true,
            entry: Some(path.to_string_lossy().trim_start_matches(r"\\?\").to_string()),
            db_path: shared_db_path()
                .map(|p| p.to_string_lossy().to_string())
                .ok(),
            message: None,
        }),
        Err(e) => Ok(McpServerStatus {
            ready: false,
            entry: None,
            db_path: shared_db_path()
                .map(|p| p.to_string_lossy().to_string())
                .ok(),
            message: Some(e.to_string()),
        }),
    }
}

#[tauri::command]
pub fn archive_workspace(data: State<'_, AppData>, workspace_id: String) -> Result<(), String> {
    data.pty.kill_workspace(&workspace_id);
    data.store
        .update(|state| {
            if let Some(ws) = state.workspaces.iter_mut().find(|w| w.id == workspace_id) {
                ws.archived = true;
                ws.status = WorkspaceStatus::Idle;
                ws.session_id = None;
            }
        })
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_workspace(data: State<'_, AppData>, workspace_id: String) -> Result<(), String> {
    data.pty.kill_workspace(&workspace_id);

    let (project_path, worktree_path, branch) = data
        .store
        .with(|state| {
            state
                .workspaces
                .iter()
                .find(|w| w.id == workspace_id)
                .and_then(|ws| {
                    state
                        .projects
                        .iter()
                        .find(|p| p.id == ws.project_id)
                        .map(|p| (p.repo_path.clone(), ws.worktree_path.clone(), ws.branch.clone()))
                })
        })
        .ok_or_else(|| "Workspace not found".to_string())?;

    git::remove_worktree(
        Path::new(&project_path),
        Path::new(&worktree_path),
        Some(&branch),
    )
    .map_err(|e| e.to_string())?;

    data.store
        .update(|state| {
            state.workspaces.retain(|w| w.id != workspace_id);
        })
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_workspace_agent(
    data: State<'_, AppData>,
    workspace_id: String,
    agent_type: AgentType,
) -> Result<Workspace, String> {
    data.store
        .update(|state| {
            let ws = state
                .workspaces
                .iter_mut()
                .find(|w| w.id == workspace_id)
                .ok_or_else(|| "Workspace not found".to_string())?;
            ws.agent_type = agent_type;
            Ok(ws.clone())
        })
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn set_workspace_role(
    data: State<'_, AppData>,
    workspace_id: String,
    role: WorkspaceRole,
) -> Result<Workspace, String> {
    data.store
        .update(|state| {
            let ws = state
                .workspaces
                .iter_mut()
                .find(|w| w.id == workspace_id)
                .ok_or_else(|| "Workspace not found".to_string())?;
            ws.role = role;
            Ok(ws.clone())
        })
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn spawn_agent(
    app: AppHandle,
    data: State<'_, AppData>,
    req: SpawnAgentRequest,
) -> Result<Workspace, String> {
    let workspace = data
        .store
        .with(|s| s.workspaces.iter().find(|w| w.id == req.workspace_id).cloned())
        .ok_or_else(|| "Workspace not found".to_string())?;

    if workspace.archived {
        return Err("Workspace is archived".into());
    }

    if !Path::new(&workspace.worktree_path).exists() {
        let msg = format!(
            "Worktree missing: {}. Delete and recreate this workspace.",
            workspace.worktree_path
        );
        let _ = data.store.update(|state| {
            if let Some(ws) = state.workspaces.iter_mut().find(|w| w.id == req.workspace_id) {
                ws.status = WorkspaceStatus::Error;
                ws.last_error = Some(msg.clone());
                ws.session_id = None;
            }
        });
        return Err(msg);
    }

    let agent_info = crate::pty::check_agent(workspace.agent_type.clone());
    if !agent_info.available {
        let cmd = workspace.agent_type.command();
        let msg = format!(
            "{cmd} not found on PATH. Install the CLI, ensure it works in a terminal, then restart Alur."
        );
        let _ = data.store.update(|state| {
            if let Some(ws) = state.workspaces.iter_mut().find(|w| w.id == req.workspace_id) {
                ws.status = WorkspaceStatus::Error;
                ws.last_error = Some(msg.clone());
                ws.session_id = None;
            }
        });
        return Err(msg);
    }

    if let Some(old) = &workspace.session_id {
        data.pty.kill(old);
    }

    let session_id = Uuid::new_v4().to_string();
    data.pty
        .create_session(
            app,
            session_id.clone(),
            Some(workspace.id.clone()),
            &workspace.worktree_path,
            workspace.agent_type.clone(),
            req.cols,
            req.rows,
        )
        .map_err(|e| {
            let msg = format!(
                "Failed to start {}: {}. If auth expired, re-login in the CLI and try again.",
                workspace.agent_type.command(),
                e
            );
            let _ = data.store.update(|state| {
                if let Some(ws) = state.workspaces.iter_mut().find(|w| w.id == req.workspace_id) {
                    ws.status = WorkspaceStatus::Error;
                    ws.last_error = Some(msg.clone());
                    ws.session_id = None;
                }
            });
            msg
        })?;

    data.store
        .update(|state| {
            let ws = state
                .workspaces
                .iter_mut()
                .find(|w| w.id == req.workspace_id)
                .unwrap();
            ws.session_id = Some(session_id);
            ws.status = WorkspaceStatus::Running;
            ws.last_error = None;
            ws.clone()
        })
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn stop_agent(data: State<'_, AppData>, workspace_id: String) -> Result<Workspace, String> {
    data.pty.kill_workspace(&workspace_id);
    data.store
        .update(|state| {
            let ws = state
                .workspaces
                .iter_mut()
                .find(|w| w.id == workspace_id)
                .ok_or_else(|| "Workspace not found".to_string())?;
            ws.session_id = None;
            ws.status = WorkspaceStatus::Idle;
            ws.last_error = None;
            Ok(ws.clone())
        })
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn pty_write(data: State<'_, AppData>, session_id: String, data_in: String) -> Result<(), String> {
    data.pty.write(&session_id, &data_in).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn pty_resize(
    data: State<'_, AppData>,
    session_id: String,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    data.pty
        .resize(&session_id, cols, rows)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn mark_session_exited(
    data: State<'_, AppData>,
    session_id: String,
    workspace_id: Option<String>,
    code: Option<u32>,
) -> Result<(), String> {
    data.pty.kill(&session_id);
    data.store
        .update(|state| {
            let apply = |ws: &mut Workspace| {
                if ws.session_id.as_deref() != Some(&session_id) {
                    return;
                }
                ws.session_id = None;
                match code {
                    Some(0) | None => {
                        ws.status = WorkspaceStatus::Exited;
                        // keep last_error if any; clear only on clean exit
                        if code == Some(0) {
                            ws.last_error = None;
                        }
                    }
                    Some(c) => {
                        ws.status = WorkspaceStatus::Error;
                        ws.last_error = Some(format!(
                            "Agent exited with code {c}. If auth expired, re-login in the CLI and Start again."
                        ));
                    }
                }
            };

            if let Some(ws_id) = workspace_id {
                if let Some(ws) = state.workspaces.iter_mut().find(|w| w.id == ws_id) {
                    apply(ws);
                }
            } else {
                for ws in state.workspaces.iter_mut() {
                    apply(ws);
                }
            }
        })
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_workspace_diff(
    data: State<'_, AppData>,
    workspace_id: String,
) -> Result<WorkspaceDiff, String> {
    let workspace = data
        .store
        .with(|s| s.workspaces.iter().find(|w| w.id == workspace_id).cloned())
        .ok_or_else(|| "Workspace not found".to_string())?;

    let path = Path::new(&workspace.worktree_path);
    let files = git::workspace_diff_files(path).map_err(|e| e.to_string())?;
    let stat = git::diff_stat(path).unwrap_or_default();

    Ok(WorkspaceDiff {
        workspace_id,
        branch: workspace.branch,
        files,
        stat,
    })
}

#[tauri::command]
pub fn list_agent_binaries() -> Vec<AgentBinaryInfo> {
    vec![
        crate::pty::check_agent(AgentType::Opencode),
        crate::pty::check_agent(AgentType::Claude),
        crate::pty::check_agent(AgentType::Codex),
    ]
}

#[tauri::command]
pub fn list_tasks(
    data: State<'_, AppData>,
    project_id: Option<String>,
    status: Option<TaskStatus>,
) -> Result<Vec<Task>, String> {
    data.tasks
        .list_tasks(project_id.as_deref(), status.as_ref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_task(
    data: State<'_, AppData>,
    req: CreateTaskRequest,
) -> Result<Task, String> {
    data.tasks.create_task(req).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_task(
    data: State<'_, AppData>,
    req: UpdateTaskRequest,
) -> Result<Task, String> {
    data.tasks.update_task(req).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_task(data: State<'_, AppData>, task_id: String) -> Result<Option<Task>, String> {
    data.tasks.get_task(&task_id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_knowledge(
    data: State<'_, AppData>,
    project_id: String,
) -> Result<Vec<KnowledgeEntry>, String> {
    data.tasks
        .list_knowledge(&project_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn upsert_knowledge(
    data: State<'_, AppData>,
    req: UpsertKnowledgeRequest,
) -> Result<KnowledgeEntry, String> {
    data.tasks
        .upsert_knowledge(&req.project_id, &req.key, &req.content)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_shared_db_path() -> Result<String, String> {
    shared_db_path()
        .map(|p| p.to_string_lossy().to_string())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn send_message(
    data: State<'_, AppData>,
    req: SendMessageRequest,
) -> Result<AgentMessage, String> {
    data.tasks
        .send_message(
            &req.project_id,
            &req.from_workspace_id,
            req.to_workspace_id.as_deref(),
            &req.content,
        )
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_messages(
    data: State<'_, AppData>,
    project_id: String,
    workspace_id: Option<String>,
    unread_only: Option<bool>,
) -> Result<Vec<AgentMessage>, String> {
    data.tasks
        .list_messages(
            &project_id,
            workspace_id.as_deref(),
            unread_only.unwrap_or(false),
        )
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn mark_message_read(
    data: State<'_, AppData>,
    message_id: String,
) -> Result<AgentMessage, String> {
    data.tasks
        .mark_message_read(&message_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn dispatch_tasks(
    data: State<'_, AppData>,
    project_id: String,
) -> Result<DispatchResult, String> {
    let builders: Vec<Workspace> = data.store.with(|state| {
        state
            .workspaces
            .iter()
            .filter(|w| {
                w.project_id == project_id
                    && !w.archived
                    && w.role == WorkspaceRole::Builder
                    && matches!(
                        w.status,
                        WorkspaceStatus::Idle | WorkspaceStatus::Exited
                    )
                    && w.session_id.is_none()
            })
            .cloned()
            .collect()
    });

    let todos = data
        .tasks
        .list_tasks(Some(&project_id), Some(&TaskStatus::Todo))
        .map_err(|e| e.to_string())?;
    let unassigned: Vec<Task> = todos
        .into_iter()
        .filter(|t| t.workspace_id.is_none())
        .collect();

    let mut assigned = Vec::new();
    let mut builder_idx = 0usize;
    let mut busy: std::collections::HashSet<String> = std::collections::HashSet::new();

    for task in unassigned {
        // pick next free builder
        let mut picked: Option<Workspace> = None;
        let start = builder_idx;
        if builders.is_empty() {
            break;
        }
        loop {
            let b = &builders[builder_idx % builders.len()];
            builder_idx += 1;
            if !busy.contains(&b.id) {
                picked = Some(b.clone());
                break;
            }
            if builder_idx % builders.len() == start % builders.len() && builder_idx > start {
                break;
            }
            if builder_idx > start + builders.len() {
                break;
            }
        }
        let Some(builder) = picked else { break };

        let updated = data
            .tasks
            .update_task(UpdateTaskRequest {
                id: task.id.clone(),
                title: None,
                description: None,
                acceptance_criteria: None,
                status: Some(TaskStatus::InProgress),
                workspace_id: Some(builder.id.clone()),
                clear_workspace: false,
            })
            .map_err(|e| e.to_string())?;

        let _ = data.tasks.send_message(
            &project_id,
            &builder.id,
            Some(&builder.id),
            &format!(
                "[dispatch] Task assigned: {} ({})",
                updated.title, updated.id
            ),
        );

        busy.insert(builder.id);
        assigned.push(updated);
    }

    let skipped = data
        .tasks
        .list_tasks(Some(&project_id), Some(&TaskStatus::Todo))
        .map(|t| t.iter().filter(|x| x.workspace_id.is_none()).count())
        .unwrap_or(0);

    Ok(DispatchResult {
        message: format!(
            "Assigned {} task(s) to idle builder(s); {} still unassigned",
            assigned.len(),
            skipped
        ),
        assigned,
        skipped,
    })
}

#[tauri::command]
pub fn submit_for_review(
    data: State<'_, AppData>,
    task_id: String,
    from_workspace_id: String,
) -> Result<Task, String> {
    let task = data
        .tasks
        .get_task(&task_id)
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "Task not found".to_string())?;

    let updated = data
        .tasks
        .update_task(UpdateTaskRequest {
            id: task_id,
            title: None,
            description: None,
            acceptance_criteria: None,
            status: Some(TaskStatus::InReview),
            workspace_id: None,
            clear_workspace: false,
        })
        .map_err(|e| e.to_string())?;

    let reviewers: Vec<Workspace> = data.store.with(|state| {
        state
            .workspaces
            .iter()
            .filter(|w| {
                w.project_id == task.project_id
                    && !w.archived
                    && w.role == WorkspaceRole::Reviewer
            })
            .cloned()
            .collect()
    });

    let body = format!(
        "[review] Task ready for review: \"{}\" ({}) worktree/workspace {}",
        updated.title, updated.id, from_workspace_id
    );

    if reviewers.is_empty() {
        let _ = data.tasks.send_message(
            &task.project_id,
            &from_workspace_id,
            None,
            &format!("{body} (broadcast — no reviewer role workspaces)"),
        );
    } else {
        for r in reviewers {
            let _ = data.tasks.send_message(
                &task.project_id,
                &from_workspace_id,
                Some(&r.id),
                &body,
            );
        }
    }

    Ok(updated)
}

#[tauri::command]
pub fn approve_and_merge(
    data: State<'_, AppData>,
    workspace_id: String,
    task_id: Option<String>,
) -> Result<MergeResult, String> {
    let (project, workspace) = data
        .store
        .with(|state| {
            state
                .workspaces
                .iter()
                .find(|w| w.id == workspace_id)
                .and_then(|ws| {
                    state
                        .projects
                        .iter()
                        .find(|p| p.id == ws.project_id)
                        .map(|p| (p.clone(), ws.clone()))
                })
        })
        .ok_or_else(|| "Workspace not found".to_string())?;

    let base = git::default_branch(Path::new(&project.repo_path)).map_err(|e| e.to_string())?;
    let output = git::merge_branch(
        Path::new(&project.repo_path),
        &workspace.branch,
        Some(&base),
    )
    .map_err(|e| e.to_string())?;

    if let Some(tid) = task_id {
        let _ = data.tasks.update_task(UpdateTaskRequest {
            id: tid,
            title: None,
            description: None,
            acceptance_criteria: None,
            status: Some(TaskStatus::Done),
            workspace_id: None,
            clear_workspace: false,
        });
    }

    let _ = data.tasks.send_message(
        &project.id,
        &workspace_id,
        None,
        &format!(
            "[merge] Approved and merged {} into {}",
            workspace.branch, base
        ),
    );

    Ok(MergeResult {
        workspace_id,
        branch: workspace.branch,
        base_branch: base,
        merged: true,
        output,
    })
}

fn paths_equal(a: &str, b: &str) -> bool {
    let norm = |s: &str| {
        s.trim_start_matches(r"\\?\")
            .replace('/', "\\")
            .trim_end_matches(['\\', '/'])
            .to_lowercase()
    };
    norm(a) == norm(b)
}
