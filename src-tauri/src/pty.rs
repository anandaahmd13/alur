use crate::models::{AgentType, PtyDataEvent, PtyExitEvent};
use anyhow::{anyhow, Context, Result};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use parking_lot::Mutex;
use portable_pty::{native_pty_system, CommandBuilder, MasterPty, PtySize, SlavePty};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::Arc;
use std::thread;
use tauri::{AppHandle, Emitter};

pub struct PtySession {
    pub workspace_id: Option<String>,
    pub writer: Arc<Mutex<Box<dyn Write + Send>>>,
    pub master: Arc<Mutex<Box<dyn MasterPty + Send>>>,
    _slave: Box<dyn SlavePty + Send>,
    pub child_killer: Box<dyn portable_pty::ChildKiller + Send + Sync>,
}

pub struct PtyManager {
    sessions: Mutex<HashMap<String, PtySession>>,
}

impl PtyManager {
    pub fn new() -> Self {
        Self {
            sessions: Mutex::new(HashMap::new()),
        }
    }

    pub fn create_session(
        &self,
        app: AppHandle,
        session_id: String,
        workspace_id: Option<String>,
        cwd: &str,
        agent: AgentType,
        cols: u16,
        rows: u16,
    ) -> Result<()> {
        self.kill(&session_id);

        let pty_system = native_pty_system();
        let pair = pty_system
            .openpty(PtySize {
                rows: rows.max(1),
                cols: cols.max(1),
                pixel_width: 0,
                pixel_height: 0,
            })
            .context("openpty failed")?;

        let mut cmd = build_agent_command(&agent)?;
        cmd.cwd(cwd);
        cmd.env("TERM", "xterm-256color");
        cmd.env("COLORTERM", "truecolor");
        #[cfg(windows)]
        {
            cmd.env("TERM_PROGRAM", "Alur");
        }

        let child = pair
            .slave
            .spawn_command(cmd)
            .with_context(|| format!("failed to spawn {}", agent.command()))?;

        let killer = child.clone_killer();
        let writer = pair
            .master
            .take_writer()
            .context("take_writer failed")?;
        let mut reader = pair
            .master
            .try_clone_reader()
            .context("try_clone_reader failed")?;

        let writer = Arc::new(Mutex::new(writer));
        let master = Arc::new(Mutex::new(pair.master));

        let session = PtySession {
            workspace_id: workspace_id.clone(),
            writer,
            master,
            _slave: pair.slave,
            child_killer: killer,
        };

        self.sessions.lock().insert(session_id.clone(), session);

        let read_id = session_id.clone();
        let read_app = app.clone();
        thread::spawn(move || {
            let mut buf = [0u8; 8192];
            loop {
                match reader.read(&mut buf) {
                    Ok(0) => break,
                    Ok(n) => {
                        let chunk = B64.encode(&buf[..n]);
                        let _ = read_app.emit(
                            "pty-data",
                            PtyDataEvent {
                                session_id: read_id.clone(),
                                data: chunk,
                            },
                        );
                    }
                    Err(_) => break,
                }
            }
        });

        let wait_id = session_id.clone();
        let wait_ws = workspace_id.clone();
        let wait_app = app;
        thread::spawn(move || {
            let mut child = child;
            let code = match child.wait() {
                Ok(status) => Some(status.exit_code()),
                Err(_) => None,
            };
            let _ = wait_app.emit(
                "pty-exit",
                PtyExitEvent {
                    session_id: wait_id,
                    workspace_id: wait_ws,
                    code,
                },
            );
        });

        Ok(())
    }

    pub fn write(&self, session_id: &str, data: &str) -> Result<()> {
        let sessions = self.sessions.lock();
        let session = sessions
            .get(session_id)
            .ok_or_else(|| anyhow!("session not found: {}", session_id))?;
        let mut writer = session.writer.lock();
        writer
            .write_all(data.as_bytes())
            .context("pty write failed")?;
        writer.flush().ok();
        Ok(())
    }

    pub fn resize(&self, session_id: &str, cols: u16, rows: u16) -> Result<()> {
        let sessions = self.sessions.lock();
        let session = sessions
            .get(session_id)
            .ok_or_else(|| anyhow!("session not found: {}", session_id))?;
        let master = session.master.lock();
        master
            .resize(PtySize {
                rows: rows.max(1),
                cols: cols.max(1),
                pixel_width: 0,
                pixel_height: 0,
            })
            .context("pty resize failed")?;
        Ok(())
    }

    pub fn kill(&self, session_id: &str) {
        if let Some(mut session) = self.sessions.lock().remove(session_id) {
            let _ = session.child_killer.kill();
        }
    }

    pub fn kill_workspace(&self, workspace_id: &str) {
        let ids: Vec<String> = self
            .sessions
            .lock()
            .iter()
            .filter(|(_, s)| s.workspace_id.as_deref() == Some(workspace_id))
            .map(|(id, _)| id.clone())
            .collect();
        for id in ids {
            self.kill(&id);
        }
    }
}

fn build_agent_command(agent: &AgentType) -> Result<CommandBuilder> {
    #[cfg(windows)]
    {
        // npm global CLIs are .cmd shims — run via cmd so PATH resolves like a user shell.
        let mut cmd = CommandBuilder::new("cmd");
        cmd.arg("/C");
        cmd.arg(agent.command());
        return Ok(cmd);
    }

    #[cfg(not(windows))]
    {
        let program =
            resolve_binary(agent.command()).unwrap_or_else(|| agent.command().to_string());
        Ok(CommandBuilder::new(program))
    }
}

fn resolve_binary(name: &str) -> Option<String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("where")
            .arg(name)
            .output()
            .ok()?;
        if !output.status.success() {
            return None;
        }
        let stdout = String::from_utf8_lossy(&output.stdout);
        stdout.lines().next().map(|s| s.trim().to_string())
    }
    #[cfg(not(windows))]
    {
        let output = std::process::Command::new("which")
            .arg(name)
            .output()
            .ok()?;
        if !output.status.success() {
            return None;
        }
        let stdout = String::from_utf8_lossy(&output.stdout);
        Some(stdout.trim().to_string())
    }
}

pub fn check_agent(agent: AgentType) -> crate::models::AgentBinaryInfo {
    let path = resolve_binary(agent.command());
    crate::models::AgentBinaryInfo {
        available: path.is_some(),
        path,
        agent_type: agent,
    }
}
