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
};

export type RunEdit = Pick<Run, "title" | "notes" | "workoutTypeId" | "effort">;
export type WorkoutType = { id: string; name: string };

// The same run can start a few seconds apart in a FIT and a GPX file
const SAME_RUN_SECONDS = 60;

const SELECT_RUN = `
  SELECT runs.id, local_date AS localDate, started_at AS startedAt, title, notes,
    workout_type_id AS workoutTypeId, workout_types.name AS workoutType,
    coalesce(counts_in_stats, 1) AS countsInStats, effort, distance, duration,
    total_time AS totalTime, heart_rate AS heartRate, cadence, ascent
  FROM runs LEFT JOIN workout_types ON workout_types.id = workout_type_id`;

/** Runs from one day to another, both included. */
export const listRuns = (db: Database, from: string, to: string) =>
  db.query<Run>(`${SELECT_RUN} WHERE local_date BETWEEN ? AND ? ORDER BY local_date, started_at`, [from, to]);

export const getRun = async (db: Database, id: string): Promise<Run | undefined> =>
  (await db.query<Run>(`${SELECT_RUN} WHERE runs.id = ?`, [id]))[0];

export const listLaps = (db: Database, runId: string) =>
  db.query<Lap>(
    "SELECT distance, duration, heart_rate AS heartRate FROM laps WHERE run_id = ? ORDER BY position",
    [runId],
  );

export const listWorkoutTypes = (db: Database) =>
  db.query<WorkoutType>("SELECT id, name FROM workout_types ORDER BY position");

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
        sql: "UPDATE runs SET cadence = coalesce(cadence, ?), ascent = coalesce(ascent, ?), updated_at = ? WHERE id = ?",
        params: [run.cadence, run.ascent, new Date().toISOString(), id],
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
              total_time, heart_rate, cadence, ascent, source)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        id, now, now, run.localDate, run.startedAt, run.distance, run.duration,
        run.totalTime, run.heartRate, run.cadence, run.ascent, run.source,
      ],
    },
    ...insertLaps(id, run.laps),
  ]);
  return { id, result: "added" };
}

export const updateRun = (db: Database, id: string, edit: RunEdit) =>
  db.transaction([
    {
      sql: "UPDATE runs SET title = ?, notes = ?, workout_type_id = ?, effort = ?, updated_at = ? WHERE id = ?",
      params: [edit.title, edit.notes, edit.workoutTypeId, edit.effort, new Date().toISOString(), id],
    },
  ]);

export const deleteRun = (db: Database, id: string) =>
  db.transaction([{ sql: "DELETE FROM runs WHERE id = ?", params: [id] }]);

export const countRuns = async (db: Database) =>
  (await db.query<{ count: number }>("SELECT count(*) AS count FROM runs"))[0].count;
