import { beforeEach, expect, test } from "vitest";
import { migrate, type Database } from "../src/db/database";
import runsTables from "../src/db/migrations/001_runs.sql?raw";
import blocksAndEquipment from "../src/db/migrations/002_blocks_and_equipment.sql?raw";
import equipmentOfOldRuns from "../src/db/migrations/003_equipment_of_old_runs.sql?raw";
import { deleteBlock, findBlock, getBlock, listBlocks, saveBlock } from "../src/db/blocks";
import { deleteEquipment, getEquipment, listEquipment, saveEquipment } from "../src/db/equipment";
import { addRun, deleteRun, getRun, listLaps, listRuns, listRunsOfBlock, saveRun, type RunEdit } from "../src/db/runs";
import { deleteWorkoutType, listWorkoutTypes, saveWorkoutType } from "../src/db/workoutTypes";
import type { ImportedRun } from "../src/lib/importFile";
import { testDatabase } from "./database";

const run: ImportedRun = {
  source: "fit", startedAt: "2026-03-02T10:00:00.000Z", localDate: "2026-03-02",
  distance: 10000.5, duration: 3000, totalTime: 3100, heartRate: 150, cadence: 180, ascent: 20,
  laps: [{ distance: 6000, duration: 1800, heartRate: 148 }, { distance: 4000.5, duration: 1200, heartRate: null }],
};

const edit: RunEdit = {
  localDate: "2026-03-02", title: "Long", notes: "Good legs", workoutTypeId: "long", effort: 6,
  distance: 10000.5, duration: 3000, heartRate: 150, trainingBlockId: null, equipmentId: null,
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
  await saveRun(db, id, edit);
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
  await saveRun(db, id, { ...edit, distance: 9990 });
  expect(await addRun(db, run)).toEqual({ id, result: "completed" });
  expect(await getRun(db, id)).toMatchObject({ title: "Long", notes: "Good legs", distance: 9990, cadence: 180 });
  expect(await listLaps(db, id)).toEqual(run.laps);
  expect(await addRun(db, run)).toEqual({ id, result: "known" });
});

test("a run entered by hand can be changed", async () => {
  const id = await saveRun(db, null, { ...edit, localDate: "2026-03-05" });
  expect(await getRun(db, id)).toMatchObject({ localDate: "2026-03-05", startedAt: null, totalTime: 3000 });
  await saveRun(db, id, { ...edit, duration: 3500, notes: "" });
  expect(await getRun(db, id)).toMatchObject({ localDate: "2026-03-02", duration: 3500, totalTime: 3500, notes: "" });
});

test("runs follow the dates of their block", async () => {
  const early = await saveRun(db, null, { ...edit, localDate: "2026-03-02" });
  const late = await saveRun(db, null, { ...edit, localDate: "2026-03-20" });
  const id = await saveBlock(db, null, { title: "Spring", goal: "", startDate: "2026-03-01", endDate: "2026-03-10" });
  const ids = async () => (await listRunsOfBlock(db, id)).map((r) => r.id);
  expect(await ids()).toEqual([early]);
  await saveBlock(db, id, { title: "Spring", goal: "", startDate: "2026-03-10", endDate: "2026-03-31" });
  expect(await ids()).toEqual([late]);

  const imported = await addRun(db, { ...run, localDate: "2026-03-15" });
  expect((await getRun(db, imported.id))!.trainingBlockId).toBe(id);

  // Taken out by hand: renaming the block does not add it again
  await saveRun(db, late, { ...edit, localDate: "2026-03-20", trainingBlockId: null });
  await saveBlock(db, id, { title: "Renamed", goal: "", startDate: "2026-03-10", endDate: "2026-03-31" });
  expect(await ids()).toEqual([imported.id]);

  await deleteBlock(db, id);
  expect(await getBlock(db, id)).toBeUndefined();
  expect((await getRun(db, imported.id))!.trainingBlockId).toBeNull();
});

test("blocks from before the goal existed get an empty one", async () => {
  const old = testDatabase();
  await old.transaction([{ sql: runsTables }, { sql: blocksAndEquipment }, { sql: "PRAGMA user_version = 3" }]);
  await old.transaction([
    { sql: "INSERT INTO training_blocks (id, created_at, updated_at, title, start_date, end_date) VALUES ('a', '', '', 'Old', '2026-01-01', '2026-02-01')" },
  ]);
  await migrate(old);
  const block = { title: "Old", goal: "", startDate: "2026-01-01", endDate: "2026-02-01" };
  expect(await getBlock(old, "a")).toEqual({ id: "a", ...block });
  await saveBlock(old, "a", { ...block, goal: "Faster" });
  expect((await getBlock(old, "a"))!.goal).toBe("Faster");
});

test("a new block does not take runs from another block", async () => {
  await saveBlock(db, null, { title: "A", goal: "", startDate: "2026-03-01", endDate: "2026-03-31" });
  await addRun(db, { ...run, localDate: "2026-03-30" });
  const b = await saveBlock(db, null, { title: "B", goal: "", startDate: "2026-03-30", endDate: "2026-04-30" });
  expect(await listRunsOfBlock(db, b)).toHaveLength(0);
  expect(findBlock(await listBlocks(db), "2026-03-30")!.title).toBe("B");
  expect(findBlock(await listBlocks(db), "2026-05-01")).toBeUndefined();
});

test("equipment totals follow the runs", async () => {
  const shoe = { name: "Shoe", type: "", brand: "", model: "", description: "", inUseSince: null, isRetired: 0 as const, baseDistance: 5000 };
  await saveEquipment(db, null, shoe);
  const [{ id }] = await listEquipment(db);
  const runId = await saveRun(db, null, { ...edit, equipmentId: id });
  expect(await getEquipment(db, id)).toMatchObject({ distance: 15000.5, duration: 3000, runs: 1 });
  expect((await getRun(db, runId))!.equipment).toBe("Shoe");
  await saveRun(db, runId, edit);
  expect(await getEquipment(db, id)).toMatchObject({ distance: 5000, runs: 0 });
  await saveRun(db, runId, { ...edit, equipmentId: id });
  await deleteEquipment(db, id);
  expect(await getRun(db, runId)).toMatchObject({ equipment: null });
});

test("runs of a renamed shoe go back to it", async () => {
  const shoe = { type: "", brand: "", model: "", description: "", isRetired: 0 as const };
  await saveEquipment(db, null, { ...shoe, name: "Old", inUseSince: "2026-01-01", baseDistance: 10000.5 });
  await saveEquipment(db, null, { ...shoe, name: "New", inUseSince: "2026-03-10", baseDistance: -10000.5 });
  await saveEquipment(db, null, { ...shoe, name: "Other", inUseSince: "2026-03-10", baseDistance: 7000 });
  const id = async (name: string) => (await listEquipment(db)).find((item) => item.name === name)!.id;
  const before = await saveRun(db, null, { ...edit, equipmentId: await id("New") });
  const after = await saveRun(db, null, { ...edit, localDate: "2026-03-10", equipmentId: await id("New") });

  await db.transaction([{ sql: equipmentOfOldRuns }]);
  await db.transaction([{ sql: equipmentOfOldRuns }]); // changes nothing more
  expect((await getRun(db, before))!.equipment).toBe("Old");
  expect((await getRun(db, after))!.equipment).toBe("New");
  expect(await getEquipment(db, await id("Old"))).toMatchObject({ baseDistance: 0, distance: 10000.5, runs: 1 });
  expect(await getEquipment(db, await id("New"))).toMatchObject({ baseDistance: 0, distance: 10000.5, runs: 1 });
  expect(await getEquipment(db, await id("Other"))).toMatchObject({ baseDistance: 7000, runs: 0 });
});

test("workout types can be added, renamed and merged", async () => {
  await saveWorkoutType(db, null, "Hills", true);
  await expect(saveWorkoutType(db, null, "hills", true)).rejects.toThrow("already");
  const hills = (await listWorkoutTypes(db)).find((type) => type.name === "Hills")!;
  await saveWorkoutType(db, hills.id, "Hill Repeats", false);
  const runId = await saveRun(db, null, { ...edit, workoutTypeId: hills.id });
  expect(await getRun(db, runId)).toMatchObject({ workoutType: "Hill Repeats", countsInStats: 0 });
  await deleteWorkoutType(db, hills.id, "interval");
  expect(await getRun(db, runId)).toMatchObject({ workoutType: "Interval Workout" });
  expect(await listWorkoutTypes(db)).toHaveLength(13);
});
