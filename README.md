# Running Diary

A running diary with a database that stays on your device. Built with [Tauri 2](https://tauri.app), React and SQLite, for Android and desktop.

- **Week:** all runs with the first line of their notes, tap to read the rest
- **Run:** totals and the intervals recorded by the watch, without breaks
- **Blocks:** training blocks with a bar per week, or all their notes in one list. Each can have a goal, and can be exported as a Markdown file for an AI to analyse
- **Overview:** totals, averages and a chart for any period or block
- **Adding runs:** from COROS, by sharing a file with the app, by choosing FIT or GPX files, or by hand
- **More:** equipment, your own workout types, backup and restore

## Commands

```bash
npm install
npm test                 # calculations, import and database
(cd src-tauri && cargo test --lib)   # database access and backup
npm run tauri dev        # desktop window with live updates
npm run tauri android build -- --debug --apk --target aarch64   # APK for the phone
```

The APK is written to `src-tauri/gen/android/app/build/outputs/apk/universal/debug/`. Install it with `adb install -r <file>`; `-r` keeps the data.

### Release version

Much smaller and faster than the debug version:

```bash
npm run tauri android build -- --apk --target aarch64
tools/sign-release.sh            # creates the signing key the first time, writes running-diary.apk
adb install -r running-diary.apk
```

Android only accepts updates signed with the same key, so keep `~/.android/running-diary.jks` and its password safe. Debug and release versions have different keys: to switch, save a backup, uninstall the app, install the other version and restore the backup.

### Publishing a version

GitHub Actions runs the tests for every pull request and every change on `main` (`.github/workflows/test.yml`). A version tag on `main` also builds and signs the app and publishes it under [Releases](https://github.com/matfroeh/running-diary/releases) (`release.yml`):

1. Set the new version in `src-tauri/tauri.conf.json` (the one Android uses), `package.json` and `src-tauri/Cargo.toml`, and merge it into `main`.
2. `git switch main && git pull && git tag v1.0.1 && git push origin v1.0.1`

This needs two secrets in the repository under Settings → Secrets and variables → Actions:

- `SIGNING_KEY_BASE64`: output of `base64 -w0 ~/.android/running-diary.jks` (macOS: `base64 -i ~/.android/running-diary.jks`)
- `SIGNING_PASSWORD`: the password of the key

### Requirements

You need Node.js 24, Rust with the Android targets, Java 21 and the Android SDK with NDK, see the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

## How it is built

| Folder | Content |
| --- | --- |
| `src/screens/` | One file per screen |
| `src/components/` | Parts used by several screens |
| `src/lib/` | Import, intervals, dates and formatting, without React |
| `src/db/` | All queries, and the tables in `migrations/` |
| `src/coros/` | Login, list of runs and download from COROS |
| `src-tauri/src/db.rs` | Passes queries on to the SQLite file |
| `src-tauri/src/coros.rs` | Requests to COROS and the way back from its login page |
| `src-tauri/src/shared.rs` | Files shared by other apps, received in `MainActivity.kt` |
| `src-tauri/src/backup.rs` | Saves and restores the database as one file |
| `src-tauri/src/export.rs` | Saves the export of a block, or shares it through `SharePlugin.kt` |
| `tools/` | Converts the database of the old webapp into a backup file: `npm run convert -- <old.db> <new file>` |
| `test/` | Tests for `src/lib` and `src/db` |
| `experiments/coros/` | Test of the COROS login and download |

- Runs are a flat list with a date. Weeks are only calculated for display.
- Screens always read from the database. There is no second copy of the data in the app.
- Units: metres, seconds, UTC for points in time, `YYYY-MM-DD` for calendar days.
- Every import ends in `importFile()` and `addRun()`. A run that starts within a minute of an existing one is not added again. A FIT file only adds missing laps to it, so notes are never overwritten.
- To change the tables, add a new file to `src/db/migrations/` and to the list in `database.ts`.
- A backup is a normal SQLite file. Restoring checks it first and then replaces everything in one step. Backups from older versions of the app are brought up to date, newer ones are refused.
- All totals and averages come from `getStats()`. Days after today do not count, and averages are weighted by running time.
- A run belongs to the block saved with it, as blocks can overlap. New runs get the block of their day.
- The COROS login is stored outside of the database, so it is not part of backups. The app only calls two reading functions of COROS. COROS allows 50 file downloads per day.
