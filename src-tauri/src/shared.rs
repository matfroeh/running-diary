//! Files that other apps have shared with this one. On Android, MainActivity.kt puts them into this folder.

use std::fs;

use base64::{prelude::BASE64_STANDARD, Engine};
use serde::Serialize;
use tauri::{AppHandle, Manager};

#[derive(Serialize)]
pub struct SharedFile {
    name: String,
    /// Base64
    content: String,
}

/// Returns each shared file once.
#[tauri::command(async)]
pub fn take_shared_files(app: AppHandle) -> Result<Vec<SharedFile>, String> {
    let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("shared");
    let Ok(entries) = fs::read_dir(dir) else {
        return Ok(vec![]); // nothing has ever been shared
    };
    let mut files = vec![];
    for path in entries.flatten().map(|entry| entry.path()) {
        let content = fs::read(&path).map_err(|e| e.to_string())?;
        fs::remove_file(&path).map_err(|e| e.to_string())?;
        let name = path.file_name().unwrap_or_default().to_string_lossy();
        // MainActivity.kt puts a number and "_" in front, so that names are unique
        let name = name.split_once('_').map_or(&*name, |(_, original)| original).to_string();
        files.push(SharedFile { name, content: BASE64_STANDARD.encode(content) });
    }
    Ok(files)
}
