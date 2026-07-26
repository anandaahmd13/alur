use crate::models::DiffFile;
use anyhow::{anyhow, bail, Context, Result};
use std::path::{Path, PathBuf};
use std::process::Command;

pub fn is_git_repo(path: &Path) -> bool {
    run_git(path, &["rev-parse", "--is-inside-work-tree"])
        .map(|out| out.trim() == "true")
        .unwrap_or(false)
}

pub fn repo_name(repo_path: &Path) -> String {
    repo_path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("repo")
        .to_string()
}

pub fn default_branch(repo_path: &Path) -> Result<String> {
    if let Ok(out) = run_git(repo_path, &["symbolic-ref", "--short", "refs/remotes/origin/HEAD"])
    {
        let name = out.trim().trim_start_matches("origin/");
        if !name.is_empty() {
            return Ok(name.to_string());
        }
    }

    for candidate in ["main", "master"] {
        if run_git(repo_path, &["rev-parse", "--verify", candidate]).is_ok() {
            return Ok(candidate.to_string());
        }
    }

    let head = run_git(repo_path, &["rev-parse", "--abbrev-ref", "HEAD"])?;
    Ok(head.trim().to_string())
}

pub fn worktree_base(repo_path: &Path) -> Result<PathBuf> {
    let parent = repo_path
        .parent()
        .ok_or_else(|| anyhow!("repo has no parent directory"))?;
    Ok(parent
        .join(".alur")
        .join(repo_name(repo_path)))
}

pub fn create_worktree(
    repo_path: &Path,
    workspace_name: &str,
    branch: &str,
    base_ref: Option<&str>,
) -> Result<PathBuf> {
    let base = worktree_base(repo_path)?;
    std::fs::create_dir_all(&base)?;
    let path = base.join(sanitize_name(workspace_name));

    if path.exists() {
        bail!("worktree path already exists: {}", path.display());
    }

    let start = base_ref
        .map(|s| s.to_string())
        .unwrap_or(default_branch(repo_path)?);

    run_git(
        repo_path,
        &[
            "worktree",
            "add",
            "-b",
            branch,
            &path.to_string_lossy(),
            &start,
        ],
    )
    .with_context(|| format!("git worktree add failed for {}", workspace_name))?;

    Ok(path)
}

pub fn remove_worktree(repo_path: &Path, worktree_path: &Path, delete_branch: Option<&str>) -> Result<()> {
    if worktree_path.exists() {
        let _ = run_git(
            repo_path,
            &[
                "worktree",
                "remove",
                "--force",
                &worktree_path.to_string_lossy(),
            ],
        );
        if worktree_path.exists() {
            std::fs::remove_dir_all(worktree_path).ok();
        }
    }

    let _ = run_git(repo_path, &["worktree", "prune"]);

    if let Some(branch) = delete_branch {
        let _ = run_git(repo_path, &["branch", "-D", branch]);
    }

    Ok(())
}

pub fn diff_stat(worktree_path: &Path) -> Result<String> {
    run_git(worktree_path, &["diff", "--stat", "HEAD"])
}

pub fn porcelain_status(worktree_path: &Path) -> Result<Vec<(String, String)>> {
    let out = run_git(worktree_path, &["status", "--porcelain"])?;
    let mut files = Vec::new();
    for line in out.lines() {
        if line.len() < 4 {
            continue;
        }
        let status = line[..2].trim().to_string();
        let path = line[3..].trim().to_string();
        if !path.is_empty() {
            files.push((status, path));
        }
    }
    Ok(files)
}

pub fn file_diff(worktree_path: &Path, file_path: &str) -> Result<String> {
    let tracked = run_git(worktree_path, &["diff", "HEAD", "--", file_path]).unwrap_or_default();
    if !tracked.trim().is_empty() {
        return Ok(tracked);
    }
    let unstaged = run_git(worktree_path, &["diff", "--", file_path]).unwrap_or_default();
    if !unstaged.trim().is_empty() {
        return Ok(unstaged);
    }
    // Untracked: show full file content as a synthetic patch.
    let full = worktree_path.join(file_path);
    match std::fs::read_to_string(&full) {
        Ok(content) => {
            let mut patch = format!("--- /dev/null\n+++ b/{}\n", file_path);
            for line in content.lines() {
                patch.push('+');
                patch.push_str(line);
                patch.push('\n');
            }
            Ok(patch)
        }
        Err(_) => Ok(format!("(untracked) {}", file_path)),
    }
}

pub fn workspace_diff_files(worktree_path: &Path) -> Result<Vec<DiffFile>> {
    let status = porcelain_status(worktree_path)?;
    let mut files = Vec::new();
    for (status, path) in status {
        let patch = file_diff(worktree_path, &path).unwrap_or_default();
        files.push(DiffFile {
            path,
            status,
            patch,
        });
    }
    Ok(files)
}

pub fn sanitize_name(name: &str) -> String {
    let s: String = name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '-'
            }
        })
        .collect();
    let s = s.trim_matches('-').to_lowercase();
    if s.is_empty() {
        "workspace".to_string()
    } else {
        s
    }
}

pub fn branch_name(workspace_name: &str) -> String {
    format!("alur/{}", sanitize_name(workspace_name))
}

/// Preflight checks before merging a workspace branch into the primary repo.
pub fn merge_preflight(repo_path: &Path, branch: &str, base: &str) -> Result<()> {
    if branch == base {
        bail!("Cannot merge branch into itself ({branch})");
    }

    // Branch must exist
    run_git(repo_path, &["rev-parse", "--verify", branch])
        .with_context(|| format!("branch not found: {branch}"))?;

    // Primary worktree must be clean (no staged/unstaged changes)
    let dirty = run_git(repo_path, &["status", "--porcelain"])?;
    if !dirty.trim().is_empty() {
        bail!(
            "Primary repo worktree is dirty. Commit or stash changes in {} before merge.\n{}",
            repo_path.display(),
            dirty.trim()
        );
    }

    // Must not be in the middle of a merge/rebase
    if repo_path.join(".git/MERGE_HEAD").exists()
        || repo_path.join(".git/rebase-merge").exists()
        || repo_path.join(".git/rebase-apply").exists()
    {
        bail!("Repo has an in-progress merge or rebase. Finish or abort it first.");
    }

    // Fast conflict probe: merge-tree if available, else skip
    if let Ok(base_oid) = run_git(repo_path, &["merge-base", base, branch]) {
        let base_oid = base_oid.trim();
        if let Ok(tree) = run_git(
            repo_path,
            &["merge-tree", base_oid, base, branch],
        ) {
            if tree.contains("<<<<<<<") || tree.contains("changed in both") {
                bail!(
                    "Merge would conflict between {branch} and {base}. Resolve manually or rebase first."
                );
            }
        }
    }

    Ok(())
}

/// Merge workspace branch into base branch from the main repo worktree.
pub fn merge_branch(repo_path: &Path, branch: &str, base_ref: Option<&str>) -> Result<String> {
    let base = base_ref
        .map(|s| s.to_string())
        .unwrap_or(default_branch(repo_path)?);

    merge_preflight(repo_path, branch, &base)?;

    // Ensure we're on base in the primary worktree
    let current = run_git(repo_path, &["rev-parse", "--abbrev-ref", "HEAD"])?;
    if current.trim() != base {
        run_git(repo_path, &["checkout", &base])
            .with_context(|| format!("checkout {base}"))?;
    }

    // Re-check clean after checkout
    let dirty = run_git(repo_path, &["status", "--porcelain"])?;
    if !dirty.trim().is_empty() {
        bail!("Worktree became dirty after checkout {base}");
    }

    let out = run_git(
        repo_path,
        &[
            "merge",
            "--no-ff",
            "--no-edit",
            "-m",
            &format!("alur: merge {branch}"),
            branch,
        ],
    )
    .with_context(|| format!("merge {branch} into {base}"))?;

    Ok(format!("Merged {branch} → {base}\n{out}"))
}

fn run_git(cwd: &Path, args: &[&str]) -> Result<String> {
    let output = Command::new("git")
        .args(args)
        .current_dir(cwd)
        .output()
        .context("failed to spawn git")?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        bail!("git {:?} failed: {}", args, stderr.trim());
    }

    Ok(String::from_utf8_lossy(&output.stdout).to_string())
}
