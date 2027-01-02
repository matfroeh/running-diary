//! Saves a text file created by the app, or passes it on to another app.

use tauri::{
    AppHandle, Wry,
    plugin::{Builder, TauriPlugin},
};

use crate::files::{choose_target, write_file};

type Result<T> = std::result::Result<T, String>;

/// Asks where to save the file. Returns false if the user cancels.
#[tauri::command(async)]
pub fn export_save(app: AppHandle, file_name: String, content: String) -> Result<bool> {
    let Some(target) = choose_target(&app, &file_name, "Markdown", "md") else {
        return Ok(false);
    };
    write_file(&app, target, content.as_bytes())?;
    Ok(true)
}

/// Opens the share menu of Android with the file.
#[tauri::command(async)]
pub fn export_share(app: AppHandle, file_name: String, content: String) -> Result<()> {
    #[cfg(target_os = "android")]
    return android::share(&app, &file_name, &content);
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, file_name, content);
        Err("Sharing only works on Android".into())
    }
}

/// Connects the app with SharePlugin.kt.
pub fn init() -> TauriPlugin<Wry> {
    let builder = Builder::new("share");
    #[cfg(target_os = "android")]
    let builder = builder.setup(|app, api| {
        use tauri::Manager;
        app.manage(android::Share(api.register_android_plugin("dev.runningdiary", "SharePlugin")?));
        Ok(())
    });
    builder.build()
}

#[cfg(target_os = "android")]
mod android {
    use std::{fs, path::Path};

    use tauri::{AppHandle, Manager, Wry, plugin::PluginHandle};

    pub struct Share(pub PluginHandle<Wry>);

    pub fn share(app: &AppHandle, file_name: &str, content: &str) -> super::Result<()> {
        // The other app reads the file later, so it stays until the next one is shared
        let dir = app.path().app_cache_dir().map_err(text)?.join("export");
        if dir.exists() {
            fs::remove_dir_all(&dir).map_err(text)?;
        }
        fs::create_dir_all(&dir).map_err(text)?;
        let path = dir.join(Path::new(file_name).file_name().ok_or("Invalid file name")?);
        fs::write(&path, content).map_err(text)?;
        app.state::<Share>().0.run_mobile_plugin("shareFile", serde_json::json!({ "path": path })).map_err(text)
    }

    fn text(error: impl ToString) -> String {
        error.to_string()
    }
}
