mod commands;
mod git;
mod mcp_config;
mod models;
mod pty;
mod store;
mod tasks;

use commands::AppData;
use pty::PtyManager;
use std::sync::Arc;
use store::StateStore;
use tasks::TaskStore;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let store = StateStore::load().expect("failed to load app state");
    let pty = Arc::new(PtyManager::new());
    let tasks = Arc::new(TaskStore::open().expect("failed to open task database"));

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(AppData { store, pty, tasks })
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
            commands::list_tasks,
            commands::create_task,
            commands::update_task,
            commands::get_task,
            commands::list_knowledge,
            commands::upsert_knowledge,
            commands::get_shared_db_path,
            commands::register_workspace_mcp,
            commands::mcp_server_status,
            commands::set_workspace_role,
            commands::send_message,
            commands::list_messages,
            commands::mark_message_read,
            commands::dispatch_tasks,
            commands::submit_for_review,
            commands::approve_and_merge,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
