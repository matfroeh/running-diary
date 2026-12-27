import { useState } from "react";
import { useNavigate } from "react-router";
import { chooseBackup, getLastBackup, restoreBackup, saveBackup, type BackupContents } from "../db/backup";
import { tauriDatabase as db } from "../db/database";
import { countRuns } from "../db/runs";
import { formatDay } from "../lib/dates";
import { useData } from "../useData";

const date = (day: string) => formatDay(day, { day: "numeric", month: "long", year: "numeric" });
const runs = (count: number) => `${count} ${count === 1 ? "run" : "runs"}`;

export function BackupScreen() {
  const navigate = useNavigate();
  const { data: count, reload } = useData("count", () => countRuns(db));
  const [chosen, setChosen] = useState<BackupContents | null>(null);
  const [message, setMessage] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const lastBackup = getLastBackup();

  const run = async (action: () => Promise<string>) => {
    setIsBusy(true);
    setMessage("");
    try {
      setMessage(await action());
    } catch (error) {
      setMessage(String(error));
    } finally {
      setIsBusy(false);
    }
  };

  const save = () => run(async () => ((await saveBackup()) ? "Backup saved" : ""));

  const choose = () =>
    run(async () => {
      setChosen(null);
      setChosen(await chooseBackup());
      return "";
    });

  const restore = () =>
    run(async () => {
      setChosen(null);
      await restoreBackup();
      reload();
      return "Backup restored";
    });

  return (
    <main>
      <header>
        <button aria-label="Back" onClick={() => navigate(-1)}>‹</button>
        <h1>Backup</h1>
        <button disabled></button>
      </header>
      {message && <p className="message">{message}</p>}

      <section className="block">
        <h2>Save a backup</h2>
        <p>
          Saves everything in one file: {runs(count ?? 0)} with all notes. Keep it on another device, as
          uninstalling the app can delete your diary.
        </p>
        <small>{lastBackup ? `Last backup: ${date(lastBackup)}` : "No backup yet"}</small>
        <button className="primary" disabled={isBusy} onClick={save}>Save backup</button>
      </section>

      <section className="block">
        <h2>Restore a backup</h2>
        {chosen ? (
          <>
            <p>
              The backup contains <strong>{runs(chosen.runs)}</strong>
              {chosen.firstDay && chosen.lastDay && ` from ${date(chosen.firstDay)} to ${date(chosen.lastDay)}`}. It
              replaces the {runs(count ?? 0)} in the app. This cannot be undone.
            </p>
            <button className="primary" disabled={isBusy} onClick={restore}>Replace everything</button>
            <button disabled={isBusy} onClick={() => setChosen(null)}>Cancel</button>
          </>
        ) : (
          <>
            <p>Choose a backup file. You see what it contains before anything is replaced.</p>
            <button disabled={isBusy} onClick={choose}>Choose file</button>
          </>
        )}
      </section>
    </main>
  );
}
