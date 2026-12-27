import type { Database } from "./database";

export type WorkoutType = { id: string; name: string; countsInStats: 0 | 1; runs: number };

export const listWorkoutTypes = (db: Database) =>
  db.query<WorkoutType>(
    `SELECT workout_types.id, name, counts_in_stats AS countsInStats, count(runs.id) AS runs
     FROM workout_types LEFT JOIN runs ON workout_type_id = workout_types.id
     GROUP BY workout_types.id ORDER BY position`,
  );

/** Creates a type (id null) or changes it. */
export async function saveWorkoutType(db: Database, id: string | null, name: string, countsInStats: boolean) {
  const [same] = await db.query<{ id: string }>("SELECT id FROM workout_types WHERE name = ? AND id IS NOT ?", [name, id]);
  if (same) throw new Error(`There is already a type called "${name}"`);
  await db.transaction([
    id
      ? { sql: "UPDATE workout_types SET name = ?, counts_in_stats = ? WHERE id = ?", params: [name, Number(countsInStats), id] }
      : {
          sql: `INSERT INTO workout_types (id, name, counts_in_stats, position)
                VALUES (?, ?, ?, (SELECT coalesce(max(position), 0) + 1 FROM workout_types))`,
          params: [crypto.randomUUID(), name, Number(countsInStats)],
        },
  ]);
}

/** Deletes a type. Its runs get the other type, or none (null). */
export const deleteWorkoutType = (db: Database, id: string, replacement: string | null) =>
  db.transaction([
    { sql: "UPDATE runs SET workout_type_id = ? WHERE workout_type_id = ?", params: [replacement, id] },
    { sql: "DELETE FROM workout_types WHERE id = ?", params: [id] },
  ]);
