// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { beforeEach, expect, test } from "vitest";
import type { Http } from "../src/coros/http";
import { getLogin, type Login } from "../src/coros/login";
import { parseRecords, syncCoros } from "../src/coros/sync";
import { migrate, type Database } from "../src/db/database";
import { listLaps, listRuns, saveRun, type Run } from "../src/db/runs";
import { testDatabase } from "./database";

const RECORDS = `Sport Records — 2026-12-13 to 2026-12-27 (2 records)
========================

1. Outdoor Run — 2026-12-26
   Location: 4x6_4x3
   Start Coordinates: 48.000000, 11.000000
   Time Window: startTimestamp=1798282718 | endTimestamp=1798287082
   Duration: 1:02:39 | Distance: 12.71 km
   LabelId: 482724532916879361 | SportType: 100

2. Track Run — 2026-12-24
   Time Window: startTimestamp=1798105120 | endTimestamp=1798106895
   LabelId: 482675703702126595 | SportType: 103`;

test("reads the list of runs", () => {
  expect(parseRecords(RECORDS)).toEqual([
    { title: "4x6_4x3", startedAt: "2026-12-26T10:58:38.000Z", labelId: "482724532916879361", sportType: 100 },
    { title: "", startedAt: "2026-12-24T09:38:40.000Z", labelId: "482675703702126595", sportType: 103 },
  ]);
  expect(parseRecords("No records found")).toEqual([]);
});

const login: Login = {
  accessToken: "old", refreshToken: "refresh", expiresAt: Date.now() + 1e10, clientId: "client",
  mcpUrl: "https://mcpeu.coros.com/mcp", tokenUrl: "https://mcpeu.coros.com/oauth2/token",
};
const gpx = `<gpx xmlns="urn:x"><trk><trkseg>${[0, 1, 2]
  .map((s) => `<trkpt lat="${48 + s * 1e-5}" lon="11"><time>2026-12-26T10:58:${38 + s}Z</time></trkpt>`)
  .join("")}</trkseg></trk></gpx>`;

/** Plays the COROS server and records what it was asked. */
function fakeCoros(file: Uint8Array | string = gpx) {
  const log: string[] = [];
  let failures = 1; // the first download breaks off
  const encode = (text: string) => new TextEncoder().encode(text);
  const respond = (body: unknown, headers: Record<string, string> = {}, status = 200) =>
    ({ status, headers, body: new Uint8Array(ArrayBuffer.isView(body) ? (body as Uint8Array) : encode(String(body))).buffer as ArrayBuffer });
  const http: Http = async ({ url, headers, body }) => {
    if (url === login.tokenUrl) {
      log.push(`token ${new URLSearchParams(body).get("grant_type")}`);
      return respond(JSON.stringify({ access_token: "new", refresh_token: "refresh2", expires_in: 1000000 }));
    }
    if (url.endsWith(".fit")) {
      log.push("download");
      if (failures-- > 0) throw new Error("interrupted");
      return respond(typeof file === "string" ? encode(file) : file);
    }
    const { id, method, params } = JSON.parse(body!);
    log.push(params.name ?? method);
    if (headers!.Authorization === "Bearer revoked") return respond("", {}, 401);
    if (id === undefined) return respond("", {}, 202);
    const text = params.name === "querySportRecords"
      ? RECORDS.split("\n2. ")[0]
      : `FIT file download URL(s):\n1. a.fit\n   https://s3eu.coros.com/fit/a.fit`;
    const result = method === "initialize" ? {} : { content: [{ type: "text", text: JSON.stringify(text) }] };
    // As in reality: a stream of events
    return respond(`event:message\ndata:${JSON.stringify({ jsonrpc: "2.0", id, result })}\n\n`, {
      "content-type": "text/event-stream", "mcp-session-id": "s1",
    });
  };
  return { http, log };
}

let db: Database;
beforeEach(async () => {
  db = testDatabase();
  await migrate(db);
  localStorage.setItem("coros", JSON.stringify(login));
});
const allRuns = () => listRuns(db, "2000-01-01", "2100-01-01");

test("adds a new run with its title, also after a dropped connection", async () => {
  const { http, log } = fakeCoros();
  expect(await syncCoros(db, http)).toMatchObject({ message: "1 added", runId: expect.any(String) });
  expect(await allRuns()).toMatchObject([{ title: "4x6_4x3", startedAt: "2026-12-26T10:58:38.000Z" }]);
  expect(log).toEqual([
    "initialize", "notifications/initialized", "querySportRecords", "queryActivityFitFileDownloadUrls", "download", "download",
  ]);
});

const realRun = "experiments/coros/.local/run.fit";
test.runIf(existsSync(realRun))("completes a known run and downloads it only once", async () => {
  const known: Run = { ...({} as Run), localDate: "2026-12-26", title: "Mine", notes: "Good legs", workoutTypeId: null,
    effort: 5, distance: 12710, duration: 3759, heartRate: 150, trainingBlockId: null, equipmentId: null };
  const id = await saveRun(db, null, known);
  await db.transaction([{ sql: "UPDATE runs SET started_at = '2026-12-26T10:58:38Z' WHERE id = ?", params: [id] }]);
  const { http, log } = fakeCoros(readFileSync(realRun));
  expect((await syncCoros(db, http)).message).toBe("0 added\n1 completed with intervals");
  expect(await allRuns()).toMatchObject([{ title: "Mine", notes: "Good legs", cadence: 184 }]);
  expect(await listLaps(db, id)).toHaveLength(22);

  log.length = 0;
  expect(await syncCoros(db, http)).toEqual({ message: "No new runs" });
  expect(log).not.toContain("download");
});

test("renews the login shortly before it expires", async () => {
  localStorage.setItem("coros", JSON.stringify({ ...login, expiresAt: Date.now() + 1000 }));
  const { http, log } = fakeCoros();
  await syncCoros(db, http);
  expect(log[0]).toBe("token refresh_token");
  expect(getLogin()).toMatchObject({ accessToken: "new", refreshToken: "refresh2", clientId: "client" });
});

test("asks to connect again if the access was revoked", async () => {
  localStorage.setItem("coros", JSON.stringify({ ...login, accessToken: "revoked" }));
  await expect(syncCoros(db, fakeCoros().http)).rejects.toThrow("connect again");
  expect(getLogin()).toBeNull();
  await expect(syncCoros(db, fakeCoros().http)).rejects.toThrow("connect to COROS first");
});
