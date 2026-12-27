// Converts a database of the old webapp "running-scheduler" into a backup file for this app.
// Usage: npm run convert -- <running-scheduler.db> <new file> [user name]
// Not taken over: planned workouts, pace charts and pictures. The old database is only read.
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const migrations = new URL("../src/db/migrations/", import.meta.url);

export function convert(source: string, target: string, userName?: string) {
  if (!existsSync(source)) throw new Error(`${source} does not exist`);
  if (existsSync(target)) throw new Error(`${target} already exists`);

  const db = new DatabaseSync(target);
  try {
    const files = readdirSync(migrations).filter((file) => file.endsWith(".sql")).sort();
    for (const file of files) db.exec(readFileSync(new URL(file, migrations), "utf8"));
    db.exec(`PRAGMA user_version = ${files.length}`);

    // Read-only, so that the old database cannot be changed by mistake
    db.prepare("ATTACH ? AS old").run(`file:${encodeURI(source)}?mode=ro`);
    const user = db
      .prepare(
        `SELECT users.id FROM old.users LEFT JOIN old.runs ON runs.user_id = users.id
         WHERE ?1 IS NULL OR users.name = ?1 GROUP BY users.id ORDER BY count(runs.id) DESC LIMIT 1`,
      )
      .get(userName ?? null)?.id as string | undefined;
    if (!user) throw new Error("User not found");

    db.exec("BEGIN");
    const copy = (sql: string) => db.prepare(sql).run({ user });
    const utc = (column: string) => `strftime('%Y-%m-%dT%H:%M:%SZ', ${column}, 'unixepoch')`;

    copy(`INSERT INTO workout_types (id, name, position)
      SELECT lower(hex(randomblob(16))), type, (SELECT max(position) FROM main.workout_types) + row_number() OVER (ORDER BY type)
      FROM (SELECT DISTINCT trim(type) AS type FROM old.runs WHERE user_id = :user AND trim(type) <> '')
      WHERE type COLLATE NOCASE NOT IN (SELECT name FROM main.workout_types)`);

    copy(`INSERT INTO main.training_blocks (id, created_at, updated_at, title, start_date, end_date)
      SELECT id, ${utc("created_at")}, ${utc("updated_at")}, title, start_date, end_date
      FROM old.journals WHERE user_id = :user`);

    copy(`INSERT INTO main.runs (id, created_at, updated_at, local_date, started_at, title, notes, workout_type_id,
        effort, distance, duration, total_time, heart_rate, source, training_block_id)
      SELECT id, ${utc("created_at")}, ${utc("updated_at")}, local_date, ${utc("started_at")}, title,
        coalesce(trim(notes), ''),
        (SELECT types.id FROM main.workout_types AS types WHERE types.name = trim(runs.type)),
        nullif(effort, 0), coalesce(distance, 0), coalesce(duration, 0),
        max(coalesce(total_time, 0), coalesce(duration, 0)), -- some old total times are too short
        heart_rate, 'running-scheduler', journal_id
      FROM old.runs WHERE user_id = :user`);

    copy(`INSERT INTO main.equipment (id, created_at, updated_at, name, type, brand, model, description,
        in_use_since, is_retired, base_distance, base_duration)
      SELECT id, ${utc("created_at")}, ${utc("updated_at")}, name, coalesce(type, ''), coalesce(brand, ''),
        coalesce(model, ''), coalesce(description, ''), in_use_since,
        status = 'retired' OR deleted_at IS NOT NULL, base_distance, base_duration
      FROM old.equipment WHERE user_id = :user`);

    copy(`INSERT INTO main.run_equipment (run_id, equipment_id)
      SELECT run_id, equipment_id FROM old.runs_equipment_mapping
      WHERE run_id IN (SELECT id FROM old.runs WHERE user_id = :user)`);

    const summary = verify(db, user);
    db.exec(readFileSync(new URL("003_equipment_of_old_runs.sql", migrations), "utf8")); // after comparing, as it corrects data
    db.exec("COMMIT");
    db.exec("DETACH old");
    return summary;
  } catch (error) {
    db.close();
    rmSync(target);
    throw error;
  } finally {
    if (db.isOpen) db.close();
  }
}

/** Compares old and new data. Any difference stops the conversion. */
function verify(db: DatabaseSync, user: string) {
  const compare = (name: string, oldSql: string, newSql: string) => {
    const before = db.prepare(oldSql).all({ user });
    const after = db.prepare(newSql).all();
    if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error(`Different result: ${name}`);
    return before.length;
  };
  const runs = compare(
    "runs",
    `SELECT id, local_date, started_at, title, coalesce(trim(notes), '') AS notes, nullif(trim(type), '') AS type,
       effort, coalesce(distance, 0) + 0.0 AS distance, coalesce(duration, 0) + 0.0 AS duration, heart_rate, journal_id
     FROM old.runs WHERE user_id = :user ORDER BY id`,
    `SELECT runs.id, local_date, unixepoch(started_at) AS started_at, title, notes, workout_types.name AS type,
       effort, distance, duration, heart_rate, training_block_id AS journal_id
     FROM main.runs LEFT JOIN main.workout_types ON workout_types.id = workout_type_id ORDER BY runs.id`,
  );
  const blocks = compare(
    "training blocks",
    "SELECT id, title, start_date, end_date FROM old.journals WHERE user_id = :user ORDER BY id",
    "SELECT id, title, start_date, end_date FROM main.training_blocks ORDER BY id",
  );
  const totals = (runs: string, mapping: string, equipment: string, where: string) =>
    `SELECT e.id, e.name, e.base_distance + coalesce(sum(r.distance), 0.0) AS distance, count(r.id) AS runs
     FROM ${equipment} e LEFT JOIN ${mapping} m ON m.equipment_id = e.id LEFT JOIN ${runs} r ON r.id = m.run_id
     ${where} GROUP BY e.id ORDER BY e.id`;
  const equipment = compare(
    "equipment",
    totals("old.runs", "old.runs_equipment_mapping", "old.equipment", "WHERE e.user_id = :user"),
    totals("main.runs", "main.run_equipment", "main.equipment", ""),
  );
  if (db.prepare("PRAGMA main.foreign_key_check").all().length) throw new Error("Broken links between tables");

  const notes = db.prepare("SELECT count(*) AS n FROM main.runs WHERE notes <> ''").get()!.n as number;
  return { runs, notes, blocks, equipment };
}

if (import.meta.main) {
  const [source, target, userName] = process.argv.slice(2);
  if (!source || !target) {
    console.error("Usage: npm run convert -- <running-scheduler.db> <new file> [user name]");
    process.exit(1);
  }
  console.log("Converted and compared:", convert(source, target, userName));
}
