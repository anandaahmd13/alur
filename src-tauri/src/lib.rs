mod commands;
mod git;
mod models;
mod pty;
mod store;

use commands::AppData;
use pty::PtyManager;
use std::sync::Arc;
use store::StateStore;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let store = StateStore::load().expect("failed to load app state");
    let pty = Arc::new(PtyManager::new());

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(AppData { store, pty })
        .invoke_handler(tauri::generate_handler![
            commands::get_app_state,
            commands::open_project,
            commands::set_active_project,
            commands::create_workspace,
            commands::archive_workspace,
            commands::delete_workspace,
            commands::set_workspace_agent,
            commands::spawn_agent,
            commands::stop_agent,
            commands::pty_write,
            commands::pty_resize,
            commands::mark_session_exited,
            commands::get_workspace_diff,
            commands::list_agent_binaries,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
