import type { ImportedRun, Lap } from "../lib/importFile";
import type { Database } from "./database";

export type Run = {
  id: string;
  localDate: string;
  startedAt: string | null;
  title: string;
  notes: string;
  workoutTypeId: string | null;
  workoutType: string | null;
  countsInStats: 0 | 1;
  effort: number | null;
  distance: number;
  duration: number;
  totalTime: number;
  heartRate: number | null;
  cadence: number | null;
  ascent: number | null;
  trainingBlockId: string | null;
  equipmentId: string | null;
  equipment: string | null;
};

export type RunEdit = Pick<
  Run,
  | "localDate" | "title" | "notes" | "workoutTypeId" | "effort" | "distance" | "duration" | "heartRate"
  | "trainingBlockId" | "equipmentId"
>;

// The same run can start a few seconds apart in a FIT and a GPX file
const SAME_RUN_SECONDS = 60;

const SELECT_RUN = `
  SELECT runs.id, local_date AS localDate, started_at AS startedAt, title, notes,
    workout_type_id AS workoutTypeId, workout_types.name AS workoutType,
    coalesce(counts_in_stats, 1) AS countsInStats, effort, distance, duration,
    total_time AS totalTime, heart_rate AS heartRate, cadence, ascent, training_block_id AS trainingBlockId,
    equipment.id AS equipmentId, equipment.name AS equipment
  FROM runs
    LEFT JOIN workout_types ON workout_types.id = workout_type_id
    LEFT JOIN run_equipment ON run_equipment.run_id = runs.id
    LEFT JOIN equipment ON equipment.id = run_equipment.equipment_id`;

/** Runs from one day to another, both included. */
export const listRuns = (db: Database, from: string, to: string) =>
  db.query<Run>(`${SELECT_RUN} WHERE local_date BETWEEN ? AND ? ORDER BY local_date, started_at`, [from, to]);

export const listAllRuns = (db: Database) => db.query<Run>(`${SELECT_RUN} ORDER BY local_date, started_at`);

export const listRunsOfBlock = (db: Database, blockId: string) =>
  db.query<Run>(`${SELECT_RUN} WHERE training_block_id = ? ORDER BY local_date, started_at`, [blockId]);

export const getRun = async (db: Database, id: string): Promise<Run | undefined> =>
  (await db.query<Run>(`${SELECT_RUN} WHERE runs.id = ?`, [id]))[0];

export const listLaps = (db: Database, runId: string) =>
  db.query<Lap>(
    "SELECT distance, duration, heart_rate AS heartRate FROM laps WHERE run_id = ? ORDER BY position",
    [runId],
  );

/** The laps of all runs of a block, by the id of the run. Runs without laps are left out. */
export async function listLapsOfBlock(db: Database, blockId: string) {
  const rows = await db.query<Lap & { runId: string }>(
    `SELECT run_id AS runId, laps.distance, laps.duration, laps.heart_rate AS heartRate
     FROM laps JOIN runs ON runs.id = run_id WHERE training_block_id = ? ORDER BY run_id, position`,
    [blockId],
  );
  const laps = new Map<string, Lap[]>();
  for (const { runId, ...lap } of rows) laps.set(runId, [...(laps.get(runId) ?? []), lap]);
  return laps;
}

const BLOCK_OF_DAY =
  "(SELECT id FROM training_blocks WHERE ? BETWEEN start_date AND end_date ORDER BY start_date DESC LIMIT 1)";

const insertLaps = (runId: string, laps: Lap[]) =>
  laps.map((lap, position) => ({
    sql: "INSERT INTO laps (run_id, position, distance, duration, heart_rate) VALUES (?, ?, ?, ?, ?)",
    params: [runId, position, lap.distance, lap.duration, lap.heartRate],
  }));

/**
 * Saves an imported run, unless it is already there. An existing run without laps gets the laps of the
 * file. Everything else about it stays as it is, especially the notes.
 */
export async function addRun(
  db: Database,
  run: ImportedRun,
): Promise<{ id: string; result: "added" | "completed" | "known" }> {
  const [existing] = await db.query<{ id: string }>(
    "SELECT id FROM runs WHERE abs(unixepoch(started_at) - unixepoch(?)) <= ?",
    [run.startedAt, SAME_RUN_SECONDS],
  );
  if (existing) {
    const { id } = existing;
    if (!run.laps.length || (await listLaps(db, id)).length) return { id, result: "known" };
    await db.transaction([
      {
        sql: "UPDATE runs SET cadence = coalesce(cadence, ?), ascent = coalesce(ascent, ?), title = iif(title = '', ?, title), updated_at = ? WHERE id = ?",
        params: [run.cadence, run.ascent, run.title ?? "", new Date().toISOString(), id],
      },
      ...insertLaps(id, run.laps),
    ]);
    return { id, result: "completed" };
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db.transaction([
    {
      sql: `INSERT INTO runs (id, created_at, updated_at, local_date, started_at, distance, duration,
              total_time, heart_rate, cadence, ascent, source, title, training_block_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${BLOCK_OF_DAY})`,
      params: [
        id, now, now, run.localDate, run.startedAt, run.distance, run.duration,
        run.totalTime, run.heartRate, run.cadence, run.ascent, run.source, run.title ?? "", run.localDate,
      ],
    },
    ...insertLaps(id, run.laps),
  ]);
  return { id, result: "added" };
}

/** Creates a run entered by hand (id null) or changes an existing one. */
export async function saveRun(db: Database, id: string | null, edit: RunEdit) {
  const runId = id ?? crypto.randomUUID();
  const now = new Date().toISOString();
  const values = [
    edit.localDate, edit.title, edit.notes, edit.workoutTypeId, edit.effort, edit.distance, edit.duration,
    edit.heartRate, edit.trainingBlockId, now,
  ];
  await db.transaction([
    id
      ? {
          sql: `UPDATE runs SET local_date = ?, title = ?, notes = ?, workout_type_id = ?, effort = ?, distance = ?,
                  duration = ?, heart_rate = ?, training_block_id = ?, updated_at = ?,
                  total_time = max(total_time, ?) WHERE id = ?`,
          params: [...values, edit.duration, runId],
        }
      : {
          sql: `INSERT INTO runs (local_date, title, notes, workout_type_id, effort, distance, duration, heart_rate,
                  training_block_id, updated_at, total_time, id, created_at, source)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual')`,
          params: [...values, edit.duration, runId, now],
        },
    { sql: "DELETE FROM run_equipment WHERE run_id = ?", params: [runId] },
    ...(edit.equipmentId
      ? [{ sql: "INSERT INTO run_equipment (run_id, equipment_id) VALUES (?, ?)", params: [runId, edit.equipmentId] }]
      : []),
  ]);
  return runId;
}

export const deleteRun = (db: Database, id: string) =>
  db.transaction([{ sql: "DELETE FROM runs WHERE id = ?", params: [id] }]);

export const countRuns = async (db: Database) =>
  (await db.query<{ count: number }>("SELECT count(*) AS count FROM runs"))[0].count;

export const getLastDay = async (db: Database) =>
  (await db.query<{ day: string | null }>("SELECT max(local_date) AS day FROM runs"))[0].day;

/** The run that started at this moment, with the number of its laps. */
export const findRunByStart = async (db: Database, startedAt: string): Promise<{ id: string; laps: number } | undefined> =>
  (
    await db.query<{ id: string; laps: number }>(
      `SELECT id, (SELECT count(*) FROM laps WHERE run_id = runs.id) AS laps
       FROM runs WHERE abs(unixepoch(started_at) - unixepoch(?)) <= ?`,
      [startedAt, SAME_RUN_SECONDS],
    )
  )[0];
