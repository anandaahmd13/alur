use crate::models::AppState;
use anyhow::{Context, Result};
use parking_lot::Mutex;
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;

#[derive(Clone)]
pub struct StateStore {
    path: PathBuf,
    inner: Arc<Mutex<AppState>>,
}

impl StateStore {
    pub fn load() -> Result<Self> {
        let path = state_path()?;
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }

        let state = if path.exists() {
            let raw = fs::read_to_string(&path).context("read state file")?;
            serde_json::from_str(&raw).unwrap_or_default()
        } else {
            AppState::default()
        };

        Ok(Self {
            path,
            inner: Arc::new(Mutex::new(state)),
        })
    }

    pub fn with<F, R>(&self, f: F) -> R
    where
        F: FnOnce(&AppState) -> R,
    {
        let guard = self.inner.lock();
        f(&guard)
    }

    pub fn update<F, R>(&self, f: F) -> Result<R>
    where
        F: FnOnce(&mut AppState) -> R,
    {
        let mut guard = self.inner.lock();
        let result = f(&mut guard);
        self.persist(&guard)?;
        Ok(result)
    }

    pub fn snapshot(&self) -> AppState {
        self.inner.lock().clone()
    }

    fn persist(&self, state: &AppState) -> Result<()> {
        let raw = serde_json::to_string_pretty(state)?;
        fs::write(&self.path, raw).context("write state file")?;
        Ok(())
    }
}

fn state_path() -> Result<PathBuf> {
    let base = dirs::data_dir().context("data dir not found")?;
    Ok(base.join("com.alur.app").join("state.json"))
}
