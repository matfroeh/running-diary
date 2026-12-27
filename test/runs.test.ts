import { beforeEach, expect, test } from "vitest";
import { migrate, type Database } from "../src/db/database";
import { addRun, deleteRun, getRun, listLaps, listRuns, updateRun } from "../src/db/runs";
import type { ImportedRun } from "../src/lib/importFile";
import { testDatabase } from "./database";

const run: ImportedRun = {
  source: "fit", startedAt: "2026-03-02T10:00:00.000Z", localDate: "2026-03-02",
  distance: 10000.5, duration: 3000, totalTime: 3100, heartRate: 150, cadence: 180, ascent: 20,
  laps: [{ distance: 6000, duration: 1800, heartRate: 148 }, { distance: 4000.5, duration: 1200, heartRate: null }],
};

let db: Database;
beforeEach(async () => {
  db = testDatabase();
  await migrate(db);
});

test("migrating twice changes nothing", async () => {
  await addRun(db, run);
  await migrate(db);
  expect(await listRuns(db, "2026-03-02", "2026-03-02")).toHaveLength(1);
});

test("saves a run with its laps", async () => {
  const { id, result } = await addRun(db, run);
  expect(result).toBe("added");
  expect(await getRun(db, id)).toMatchObject({ distance: 10000.5, heartRate: 150, title: "", countsInStats: 1 });
  expect(await listLaps(db, id)).toEqual(run.laps);
});

test("importing a run again keeps the notes", async () => {
  const { id } = await addRun(db, run);
  await updateRun(db, id, { title: "Long", notes: "Good legs", workoutTypeId: "long", effort: 6 });
  expect(await addRun(db, { ...run, source: "gpx", startedAt: "2026-03-02T10:00:04Z" })).toEqual({ id, result: "known" });
  expect(await getRun(db, id)).toMatchObject({ title: "Long", notes: "Good legs", workoutType: "Long Run", effort: 6 });
});

test("two runs on one day are both kept", async () => {
  await addRun(db, run);
  expect((await addRun(db, { ...run, startedAt: "2026-03-02T17:00:00Z" })).result).toBe("added");
});

test("lists only the runs of the given days", async () => {
  await addRun(db, run);
  expect(await listRuns(db, "2026-02-23", "2026-03-01")).toHaveLength(0);
  expect(await listRuns(db, "2026-03-02", "2026-03-08")).toHaveLength(1);
});

test("deleting a run deletes its laps", async () => {
  const { id } = await addRun(db, run);
  await deleteRun(db, id);
  expect(await getRun(db, id)).toBeUndefined();
  expect(await listLaps(db, id)).toEqual([]);
});

test("an invalid lap leaves nothing behind", async () => {
  const laps = [{ distance: null as never, duration: 1, heartRate: null }];
  await expect(addRun(db, { ...run, laps })).rejects.toThrow();
  expect(await listRuns(db, "2026-03-02", "2026-03-02")).toHaveLength(0);
});

test("a FIT file adds laps to a run without laps and keeps the rest", async () => {
  const { id } = await addRun(db, { ...run, source: "gpx", distance: 9990, laps: [], cadence: null });
  await updateRun(db, id, { title: "Long", notes: "Good legs", workoutTypeId: null, effort: null });
  expect(await addRun(db, run)).toEqual({ id, result: "completed" });
  expect(await getRun(db, id)).toMatchObject({ title: "Long", notes: "Good legs", distance: 9990, cadence: 180 });
  expect(await listLaps(db, id)).toEqual(run.laps);
  expect(await addRun(db, run)).toEqual({ id, result: "known" });
});
