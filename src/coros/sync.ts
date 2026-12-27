import type { Database } from "../db/database";
import { findRunByStart, getLastDay } from "../db/runs";
import { addDays, today } from "../lib/dates";
import { importFiles, type ImportSummary } from "../lib/importFiles";
import { openCoros, type CallTool } from "./client";
import type { Http } from "./http";
import { getValidLogin } from "./login";

const RUNNING = [100, 101, 102, 103]; // outdoor, indoor, trail, track
const FIRST_SYNC_DAYS = 28;
const OVERLAP_DAYS = 7; // finds runs that reached COROS late
const MAX_FILES = 20; // COROS allows 50 files per day
const ATTEMPTS = 3; // the file server sometimes drops the connection

export type CorosRecord = { title: string; startedAt: string; labelId: string; sportType: number };

/** COROS only delivers a text for reading, one numbered paragraph per run. */
export function parseRecords(text: string): CorosRecord[] {
  return text.split(/^\d+\. /m).slice(1).flatMap((paragraph) => {
    const find = (pattern: RegExp) => paragraph.match(pattern)?.[1].trim();
    const start = find(/startTimestamp=(\d+)/);
    const labelId = find(/LabelId: (\d+)/);
    const sportType = find(/SportType: (\d+)/);
    if (!start || !labelId || !sportType) return [];
    return {
      title: find(/^\s*Location: (.*)$/m) ?? "", // this is the name of the run in the COROS app
      startedAt: new Date(Number(start) * 1000).toISOString(),
      labelId,
      sportType: Number(sportType),
    };
  });
}

/** Gets all runs since the last one in the diary. */
export async function syncCoros(db: Database, http: Http): Promise<ImportSummary> {
  const callTool = await openCoros(http, await getValidLogin(http));

  const lastDay = await getLastDay(db);
  const from = addDays(lastDay && lastDay < today() ? lastDay : today(), lastDay ? -OVERLAP_DAYS : -FIRST_SYNC_DAYS);
  const text = await callTool("querySportRecords", {
    startDate: from.replaceAll("-", ""),
    endDate: addDays(today(), 1).replaceAll("-", ""), // COROS may be in another time zone
    sportTypeCodes: RUNNING,
    limit: 100,
  });
  const records = parseRecords(text).sort((a, b) => a.startedAt.localeCompare(b.startedAt));

  const missing: CorosRecord[] = [];
  for (const record of records) {
    const run = await findRunByStart(db, record.startedAt);
    if (!run?.laps) missing.push(record); // new, or without intervals
  }
  if (!missing.length) return { message: "No new runs" };

  const summary = await importFiles(
    db,
    missing.slice(0, MAX_FILES).map((record) => ({
      name: record.title || "Run",
      title: record.title,
      read: () => download(http, callTool, record),
    })),
  );
  const rest = missing.length - MAX_FILES;
  return rest > 0 ? { ...summary, message: `${summary.message}\n${rest} more: please sync again` } : summary;
}

async function download(http: Http, callTool: CallTool, { labelId, sportType }: CorosRecord) {
  const text = await callTool("queryActivityFitFileDownloadUrls", { labelId, sportType });
  const url = text.match(/https:\/\/\S+/)?.[0];
  if (!url) throw new Error("COROS did not provide a file");
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await http({ method: "GET", url });
      if (response.status >= 400) throw new Error(`COROS answered with error ${response.status}`);
      return response.body;
    } catch (error) {
      if (attempt === ATTEMPTS) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 500));
    }
  }
}
