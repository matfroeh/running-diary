//! Lets the user choose where to save a file.

use std::io::Write;

use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_fs::{FilePath, FsExt, OpenOptions};

/// Returns nothing if the user cancels. `extension` is only used on desktop.
pub fn choose_target(app: &AppHandle, file_name: &str, description: &str, extension: &str) -> Option<FilePath> {
    // Android needs exactly one type here: without one, the plugin sends an empty list, which matches no storage
    // location, and the user cannot leave the folder "Downloads"
    let file_type = if cfg!(target_os = "android") { "application/octet-stream" } else { extension };
    app.dialog().file().set_file_name(file_name).add_filter(description, &[file_type]).blocking_save_file()
}

pub fn write_file(app: &AppHandle, target: FilePath, content: &[u8]) -> Result<(), String> {
    // The plugin can also write to places that Android only gives access to through its file picker
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    let mut file = app.fs().open(target, options).map_err(|e| e.to_string())?;
    file.write_all(content).and_then(|_| file.flush()).map_err(|e| e.to_string())
}
