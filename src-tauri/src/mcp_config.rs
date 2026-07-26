use crate::models::{Project, Workspace};
use crate::tasks::shared_db_path;
use anyhow::{bail, Context, Result};
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};

/// Resolve the Alur MCP server entry script (dist/index.js).
pub fn resolve_mcp_entry() -> Result<PathBuf> {
    if let Ok(p) = std::env::var("ALUR_MCP_ENTRY") {
        let path = PathBuf::from(p);
        if path.exists() {
            return Ok(path);
        }
    }

    // Dev layout: <repo>/src-tauri → <repo>/packages/mcp-server/dist/index.js
    let dev = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("packages")
        .join("mcp-server")
        .join("dist")
        .join("index.js");
    if let Ok(canon) = fs::canonicalize(&dev) {
        return Ok(canon);
    }

    // Fallback: next to current exe (future packaged layout)
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let candidate = dir.join("alur-mcp").join("index.js");
            if candidate.exists() {
                return Ok(candidate);
            }
        }
    }

    bail!(
        "Alur MCP entry not found. Build it with `pnpm mcp:build` or set ALUR_MCP_ENTRY."
    )
}

pub fn write_workspace_mcp_config(project: &Project, workspace: &Workspace) -> Result<PathBuf> {
    let entry = resolve_mcp_entry()?;
    let db = shared_db_path()?;
    let worktree = Path::new(&workspace.worktree_path);
    if !worktree.exists() {
        bail!("worktree missing: {}", worktree.display());
    }

    let node = resolve_node_bin();
    let entry_str = path_for_json(&entry);
    let db_str = path_for_json(&db);

    // Claude Code / common: .mcp.json
    let mcp_json = json!({
        "mcpServers": {
            "alur": {
                "command": node,
                "args": [entry_str],
                "env": {
                    "ALUR_DB_PATH": db_str,
                    "ALUR_PROJECT_ID": project.id,
                    "ALUR_WORKSPACE_ID": workspace.id
                }
            }
        }
    });
    let mcp_path = worktree.join(".mcp.json");
    fs::write(
        &mcp_path,
        serde_json::to_string_pretty(&mcp_json)? + "\n",
    )
    .with_context(|| format!("write {}", mcp_path.display()))?;

    // OpenCode-style merge into opencode.json if present, else create minimal
    write_opencode_mcp(worktree, &node, &entry_str, &db_str, project, workspace)?;

    // Alur marker for debugging
    let marker_dir = worktree.join(".alur");
    fs::create_dir_all(&marker_dir)?;
    let marker = marker_dir.join("mcp.json");
    fs::write(
        &marker,
        serde_json::to_string_pretty(&json!({
            "server": "alur",
            "entry": entry_str,
            "dbPath": db_str,
            "projectId": project.id,
            "workspaceId": workspace.id,
            "writtenAt": chrono::Utc::now().to_rfc3339(),
        }))?
            + "\n",
    )?;

    Ok(mcp_path)
}

fn write_opencode_mcp(
    worktree: &Path,
    node: &str,
    entry: &str,
    db: &str,
    project: &Project,
    workspace: &Workspace,
) -> Result<()> {
    let path = worktree.join("opencode.json");
    let mut root: Value = if path.exists() {
        let raw = fs::read_to_string(&path)?;
        serde_json::from_str(&raw).unwrap_or_else(|_| json!({}))
    } else {
        json!({})
    };

    if !root.is_object() {
        root = json!({});
    }
    let obj = root.as_object_mut().unwrap();
    let mcp = obj.entry("mcp").or_insert_with(|| json!({}));
    if !mcp.is_object() {
        *mcp = json!({});
    }
    let mcp_obj = mcp.as_object_mut().unwrap();
    mcp_obj.insert(
        "alur".into(),
        json!({
            "type": "local",
            "command": [node, entry],
            "enabled": true,
            "environment": {
                "ALUR_DB_PATH": db,
                "ALUR_PROJECT_ID": project.id,
                "ALUR_WORKSPACE_ID": workspace.id
            }
        }),
    );

    fs::write(&path, serde_json::to_string_pretty(&root)? + "\n")
        .with_context(|| format!("write {}", path.display()))?;
    Ok(())
}

fn resolve_node_bin() -> String {
    #[cfg(windows)]
    {
        if let Ok(out) = std::process::Command::new("where").arg("node").output() {
            if out.status.success() {
                if let Some(line) = String::from_utf8_lossy(&out.stdout).lines().next() {
                    let p = line.trim();
                    if !p.is_empty() {
                        return p.to_string();
                    }
                }
            }
        }
        "node".into()
    }
    #[cfg(not(windows))]
    {
        if let Ok(out) = std::process::Command::new("which").arg("node").output() {
            if out.status.success() {
                let p = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if !p.is_empty() {
                    return p;
                }
            }
        }
        "node".into()
    }
}

fn path_for_json(path: &Path) -> String {
    path.to_string_lossy()
        .trim_start_matches(r"\\?\")
        .replace('\\', "/")
}


