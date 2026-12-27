# Running Diary

A running diary with a database that stays on your device. Built with [Tauri 2](https://tauri.app), React and SQLite, for Android and desktop.

**Prototype:** import FIT and GPX files, see a week with its notes, see a run with its intervals, edit title, type, effort and notes, save and restore a backup.

## Commands

```bash
npm install
npm test                 # calculations, import and database
(cd src-tauri && cargo test --lib)   # database access and backup
npm run tauri dev        # desktop window with live updates
npm run tauri android build -- --debug --apk --target aarch64   # APK for the phone
```

The APK is written to `src-tauri/gen/android/app/build/outputs/apk/universal/debug/`. Install it with `adb install -r <file>`; `-r` keeps the data.

You need Node.js 24, Rust with the Android targets, Java 21 and the Android SDK with NDK, see the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

## How it is built

| Folder | Content |
| --- | --- |
| `src/screens/` | One file per screen: week, run, edit run |
| `src/lib/` | Import, intervals, dates and formatting, without React |
| `src/db/` | All queries, and the tables in `migrations/` |
| `src-tauri/src/db.rs` | Passes queries on to the SQLite file |
| `src-tauri/src/backup.rs` | Saves and restores the database as one file |
| `tools/` | Converts the database of the old webapp into a backup file: `npm run convert -- <old.db> <new file>` |
| `test/` | Tests for `src/lib` and `src/db` |
| `experiments/coros/` | Test of the COROS login and download |

- Runs are a flat list with a date. Weeks are only calculated for display.
- Screens always read from the database. There is no second copy of the data in the app.
- Units: metres, seconds, UTC for points in time, `YYYY-MM-DD` for calendar days.
- Every import ends in `importFile()` and `addRun()`. A run that starts within a minute of an existing one is not added again. A FIT file only adds missing laps to it, so notes are never overwritten.
- To change the tables, add a new file to `src/db/migrations/` and to the list in `database.ts`.
- A backup is a normal SQLite file. Restoring checks it first and then replaces everything in one step. Backups from older versions of the app are brought up to date, newer ones are refused.
