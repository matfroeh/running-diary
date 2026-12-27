import { invoke } from "@tauri-apps/api/core";
import { useEffect } from "react";
import { useNavigate } from "react-router";
import { fromBase64 } from "./coros/http";
import { tauriDatabase } from "./db/database";
import { mondayOf, today } from "./lib/dates";
import { importFiles } from "./lib/importFiles";

/** Imports files that were shared with the app, at the start and whenever it comes to the front. */
export function useSharedFiles() {
  const navigate = useNavigate();
  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const files = await invoke<{ name: string; content: string }[]>("take_shared_files");
      if (!files.length) return;
      const { runId, day, message } = await importFiles(
        tauriDatabase,
        files.map(({ name, content }) => ({ name, read: async () => fromBase64(content) })),
      );
      if (runId) navigate(`/run/${runId}`);
      else navigate(`/week/${mondayOf(day ?? today())}`, { state: { message } });
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, []);
}
