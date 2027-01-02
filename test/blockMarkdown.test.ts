import { beforeEach, expect, test } from "vitest";
import { getBlock, saveBlock } from "../src/db/blocks";
import { migrate, type Database } from "../src/db/database";
import { addRun, listLapsOfBlock, listRunsOfBlock, saveRun, type RunEdit } from "../src/db/runs";
import { blockFileName, blockToMarkdown } from "../src/lib/blockMarkdown";
import { testDatabase } from "./database";

const edit: RunEdit = {
  localDate: "2026-03-03", title: "", notes: "", workoutTypeId: "easy", effort: null,
  distance: 0, duration: 0, heartRate: null, trainingBlockId: null, equipmentId: null,
};

let db: Database;
let blockId: string;
beforeEach(async () => {
  db = testDatabase();
  await migrate(db);
  blockId = await saveBlock(db, null, { title: "Spring", goal: "Sub 1:35\n# no heading", startDate: "2026-03-04", endDate: "2026-03-29" });
});

const create = async (today: string) =>
  blockToMarkdown((await getBlock(db, blockId))!, await listRunsOfBlock(db, blockId), await listLapsOfBlock(db, blockId), today);

test("describes goal, totals, runs and laps", async () => {
  const { id } = await addRun(db, {
    source: "fit", startedAt: "2026-03-05T10:00:00.000Z", localDate: "2026-03-05",
    distance: 5000, duration: 1500, totalTime: 1620, heartRate: 150, cadence: 176, ascent: 0,
    laps: [
      { distance: 3000, duration: 900, heartRate: 148 },
      { distance: 10, duration: 120, heartRate: 110 },
      { distance: 2000, duration: 600, heartRate: null },
    ],
  });
  await saveRun(db, id, {
    ...edit, localDate: "2026-03-05", title: "2 parts", workoutTypeId: "tempo", effort: 7, distance: 5000, duration: 1500,
    heartRate: 150, trainingBlockId: blockId, notes: "Good\n\n## legs",
  });
  const text = await create("2026-03-12");
  expect(text).toContain("- Period: 2026-03-04 to 2026-03-29 (4 weeks, in progress, now in week 2)\n- Exported: 2026-03-12");
  expect(text).toContain("## Goal\n\n> Sub 1:35\n> # no heading\n\n");
  // The first week starts with the block, weeks to come are left out
  expect(text).toContain(`| 1 (from 2026-03-04) | 1 | 5.0 | 25:00 | 5:00 | 150 | 7.0 | 5.0 |
| 2 (from 2026-03-09) | 0 | – | – | – | – | – | – |
| All | 1 | 5.0 | 25:00 | 5:00 | 150 | 7.0 | 5.0 |`);
  expect(text.slice(text.indexOf("### "))).toBe(`### Thu 2026-03-05: 2 parts

- Week: 1
- Type: Tempo Run
- Distance: 5.00 km
- Time: 25:00
- Time with breaks: 27:00
- Pace: 5:00 /km
- Heart rate: 150
- Cadence: 176
- Ascent: 0 m
- Effort: 7 / 10
- Notes:

> Good
>
> ## legs

| Lap | Distance | Time | Pace | Heart rate |
| --- | --- | --- | --- | --- |
| 1 | 3.00 | 15:00 | 5:00 | 148 |
| 2 | 2.00 | 10:00 | 5:00 | not recorded |
`);
});

test("marks what is unknown or not counted", async () => {
  await saveRun(db, null, { ...edit, localDate: "2026-03-10", workoutTypeId: null, duration: 1800, trainingBlockId: blockId });
  await saveRun(db, null, { ...edit, localDate: "2026-03-11", workoutTypeId: "rest", notes: "Tired", trainingBlockId: blockId });
  await saveRun(db, null, { ...edit, localDate: "2026-04-02", distance: 8000, duration: 2400, trainingBlockId: blockId });
  const text = await create("2026-04-05");
  expect(text).toContain("(4 weeks, finished)");
  expect(text).toContain("| All | 1 | 0.0 | 30:00 | not recorded | not recorded | not recorded | 0.0 |");
  expect(text).toContain("### Tue 2026-03-10: Run\n\n- Week: 2\n- Type: not recorded\n- Distance: not recorded\n- Time: 30:00\n");
  expect(text).toContain("- Pace: not recorded\n");
  expect(text).toContain("### Wed 2026-03-11: Rest Day\n\n- Week: 2\n- Type: Rest Day (not in totals)\n- Notes:\n\n> Tired\n\n");
  expect(text).toContain("- Week: outside the dates of the block\n- Type: Easy Run (not in totals)\n- Distance: 8.00 km");
});

test("works without goal and runs", async () => {
  await saveBlock(db, blockId, { title: "Spring", goal: "", startDate: "2026-03-04", endDate: "2026-03-29" });
  const text = await create("2026-03-01");
  expect(text).toContain("not started");
  expect(text).toContain("No goal was written down.");
  expect(text.endsWith("## Runs\n\nNo runs yet.\n")).toBe(true);
});

test("file names contain no special characters", () => {
  const name = (title: string) => blockFileName({ id: "", title, goal: "", startDate: "2026-03-02", endDate: "2026-03-29" });
  expect(name("Halbmarathon: Frühling / 1")).toBe("halbmarathon-frühling-1-2026-03-02.md");
  expect(name("🏃")).toBe("training-block-2026-03-02.md");
});
