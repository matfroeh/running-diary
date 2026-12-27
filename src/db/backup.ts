import { invoke } from "@tauri-apps/api/core";
import { today } from "../lib/dates";
import { LATEST_VERSION, migrate, tauriDatabase } from "./database";

export type BackupContents = { runs: number; firstDay: string | null; lastDay: string | null };

const LAST_BACKUP = "lastBackup";
export const getLastBackup = () => localStorage.getItem(LAST_BACKUP);

/** Returns false if the user cancels. */
export async function saveBackup() {
  const isSaved = await invoke<boolean>("backup_save", { fileName: `running-diary-${today()}.db` });
  if (isSaved) localStorage.setItem(LAST_BACKUP, today());
  return isSaved;
}

/** Lets the user choose a backup and checks it, without changing anything. Returns null if the user cancels. */
export const chooseBackup = () =>
  invoke<BackupContents | null>("backup_choose", { latestVersion: LATEST_VERSION });

/** Replaces all data with the backup chosen before. */
export async function restoreBackup() {
  await invoke("backup_restore", { latestVersion: LATEST_VERSION });
  await migrate(tauriDatabase); // the backup can come from an older version of the app
}
