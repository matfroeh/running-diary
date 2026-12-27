mod backup;
mod db;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            // Private app folder: /data/data/dev.runningdiary on Android, ~/.local/share/dev.runningdiary on Linux
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            app.manage(db::open(&dir.join("running-diary.db"))?);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            db::db_query,
            db::db_transaction,
            backup::backup_save,
            backup::backup_choose,
            backup::backup_restore,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
