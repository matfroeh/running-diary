//! Saves the whole database as one file and restores it from there.

use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    time::Duration,
};

use rusqlite::{backup::Backup, Connection, OpenFlags};
use serde::Serialize;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_fs::{FsExt, OpenOptions};

use crate::db::Db;

type Result<T> = std::result::Result<T, String>;

const NOT_A_BACKUP: &str = "This file is not a backup of Running Diary";

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Contents {
    runs: i64,
    first_day: Option<String>,
    last_day: Option<String>,
}

/// Asks where to save the backup. Returns false if the user cancels.
#[tauri::command(async)]
pub fn backup_save(app: AppHandle, db: State<Db>, file_name: String) -> Result<bool> {
    // Android needs exactly one type here: without one, the plugin sends an empty list, which matches no storage
    // location, and the user cannot leave the folder "Downloads"
    let file_type = if cfg!(target_os = "android") { "application/octet-stream" } else { "db" };
    let dialog = app.dialog().file().set_file_name(file_name).add_filter("Backup", &[file_type]);
    let Some(target) = dialog.blocking_save_file() else {
        return Ok(false);
    };
    let copy = temporary_file(&app, "backup.db")?;
    export(&*db.lock()?, &copy)?;
    let content = fs::read(&copy).map_err(text)?;
    fs::remove_file(&copy).map_err(text)?;

    // The plugin can also write to places that Android only gives access to through its file picker
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    let mut file = app.fs().open(target, options).map_err(text)?;
    file.write_all(&content).and_then(|_| file.flush()).map_err(text)?;
    Ok(true)
}

/// Asks for a backup and checks it. Nothing is changed yet. Returns null if the user cancels.
#[tauri::command(async)]
pub fn backup_choose(app: AppHandle, latest_version: i64) -> Result<Option<Contents>> {
    let Some(source) = app.dialog().file().blocking_pick_file() else {
        return Ok(None);
    };
    let content = app.fs().read(source).map_err(text)?;
    let copy = temporary_file(&app, "restore.db")?;
    fs::write(&copy, content).map_err(text)?;
    inspect(&copy, latest_version).map(Some)
}

/// Replaces all data with the backup chosen before.
#[tauri::command(async)]
pub fn backup_restore(app: AppHandle, db: State<Db>, latest_version: i64) -> Result<()> {
    let copy = app.path().app_cache_dir().map_err(text)?.join("restore.db");
    inspect(&copy, latest_version)?;
    replace(&copy, &mut *db.lock()?)?;
    fs::remove_file(&copy).map_err(text)
}

fn export(connection: &Connection, target: &Path) -> Result<()> {
    // Also contains the changes that are still in the -wal file
    connection.execute("VACUUM INTO ?", [target.to_string_lossy()]).map(drop).map_err(text)
}

fn inspect(path: &Path, latest_version: i64) -> Result<Contents> {
    let open = || -> rusqlite::Result<(String, i64, Contents)> {
        let backup = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        let state = backup.query_row("PRAGMA integrity_check", [], |row| row.get(0))?;
        let version = backup.query_row("PRAGMA user_version", [], |row| row.get(0))?;
        let contents = backup.query_row(
            "SELECT count(*), min(local_date), max(local_date) FROM runs",
            [],
            |row| Ok(Contents { runs: row.get(0)?, first_day: row.get(1)?, last_day: row.get(2)? }),
        )?;
        Ok((state, version, contents))
    };
    let (state, version, contents) = open().map_err(|_| NOT_A_BACKUP)?;
    if version < 1 {
        return Err(NOT_A_BACKUP.into());
    }
    if state != "ok" {
        return Err("This backup is damaged".into());
    }
    if version > latest_version {
        return Err("This backup is from a newer version of the app. Please update the app first".into());
    }
    Ok(contents)
}

/// Copies everything in one step: if it fails, the old data stays.
fn replace(source: &Path, connection: &mut Connection) -> Result<()> {
    let source = Connection::open_with_flags(source, OpenFlags::SQLITE_OPEN_READ_ONLY).map_err(text)?;
    let backup = Backup::new(&source, connection).map_err(text)?;
    backup.run_to_completion(1000, Duration::from_millis(5), None).map_err(text)
}

fn temporary_file(app: &AppHandle, name: &str) -> Result<PathBuf> {
    let dir = app.path().app_cache_dir().map_err(text)?;
    fs::create_dir_all(&dir).map_err(text)?;
    let path = dir.join(name);
    if path.exists() {
        fs::remove_file(&path).map_err(text)?; // left over from an interrupted attempt
    }
    Ok(path)
}

fn text(error: impl ToString) -> String {
    error.to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;

    const TABLES: &str = include_str!("../../src/db/migrations/001_runs.sql");

    struct Folder(PathBuf);
    impl Folder {
        fn new(name: &str) -> Self {
            let path = std::env::temp_dir().join(format!("running-diary-{name}-{}", std::process::id()));
            fs::create_dir_all(&path).unwrap();
            Folder(path)
        }
        fn file(&self, name: &str) -> PathBuf {
            self.0.join(name)
        }
    }
    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn database(path: &Path, days: &[&str]) -> Db {
        let db = db::open(path).unwrap();
        let connection = db.lock().unwrap();
        connection.execute_batch(TABLES).unwrap();
        connection.pragma_update(None, "user_version", 1).unwrap();
        for day in days {
            connection
                .execute(
                    "INSERT INTO runs (id, created_at, updated_at, local_date, notes, distance, duration, total_time, source)
                     VALUES (?1, '', '', ?1, 'Good legs', 1, 1, 1, 'fit')",
                    [day],
                )
                .unwrap();
        }
        drop(connection);
        db
    }

    #[test]
    fn restores_a_backup_completely() {
        let folder = Folder::new("restore");
        let old = database(&folder.file("old.db"), &["2026-01-01", "2026-02-01"]);
        let new = database(&folder.file("new.db"), &["2026-03-01"]);
        let file = folder.file("backup.db");
        export(&*old.lock().unwrap(), &file).unwrap();

        let expected = Contents {
            runs: 2,
            first_day: Some("2026-01-01".into()),
            last_day: Some("2026-02-01".into()),
        };
        assert_eq!(inspect(&file, 1).unwrap(), expected);
        replace(&file, &mut *new.lock().unwrap()).unwrap();
        drop(new);

        // Still there after a restart, and the database still works as before
        let new = db::open(&folder.file("new.db")).unwrap();
        let connection = new.lock().unwrap();
        let get = |sql: &str| connection.query_row(sql, [], |row| row.get::<_, String>(0)).unwrap();
        assert_eq!(get("SELECT group_concat(local_date || notes) FROM runs"), "2026-01-01Good legs,2026-02-01Good legs");
        assert_eq!(get("PRAGMA journal_mode"), "wal");
        assert!(connection.execute("INSERT INTO laps VALUES ('unknown', 0, 1, 1, 1)", []).is_err());
    }

    #[test]
    fn rejects_unsuitable_files() {
        let folder = Folder::new("reject");
        let text = folder.file("text.db");
        fs::write(&text, "hello").unwrap();
        assert_eq!(inspect(&text, 1).unwrap_err(), NOT_A_BACKUP);
        fs::write(&text, "").unwrap();
        assert_eq!(inspect(&text, 1).unwrap_err(), NOT_A_BACKUP);

        let file = folder.file("newer.db");
        export(&*database(&folder.file("a.db"), &[]).lock().unwrap(), &file).unwrap();
        assert!(inspect(&file, 1).is_ok());
        Connection::open(&file).unwrap().pragma_update(None, "user_version", 2).unwrap();
        assert!(inspect(&file, 1).unwrap_err().contains("newer version"));
    }
}
