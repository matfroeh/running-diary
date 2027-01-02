import { invoke } from "@tauri-apps/api/core";
import runs from "./migrations/001_runs.sql?raw";
import blocksAndEquipment from "./migrations/002_blocks_and_equipment.sql?raw";
import equipmentOfOldRuns from "./migrations/003_equipment_of_old_runs.sql?raw";
import blockGoal from "./migrations/004_block_goal.sql?raw";

export type Param = string | number | null;
export type Statement = { sql: string; params?: Param[] };

/** The app talks to SQLite through this interface; tests use a database in memory. */
export interface Database {
  query<Row>(sql: string, params?: Param[]): Promise<Row[]>;
  /** Runs all statements, or none of them if one fails. */
  transaction(statements: Statement[]): Promise<void>;
}

export const tauriDatabase: Database = {
  query: (sql, params = []) => invoke("db_query", { sql, params }),
  transaction: (statements) => invoke("db_transaction", { statements }),
};

// Never change a published migration, add a new one at the end
const migrations = [runs, blocksAndEquipment, equipmentOfOldRuns, blockGoal];
export const LATEST_VERSION = migrations.length;

/** Brings the tables up to date. SQLite remembers the version in user_version. */
export async function migrate(db: Database) {
  const [{ user_version }] = await db.query<{ user_version: number }>("PRAGMA user_version");
  for (let version = user_version; version < migrations.length; version++) {
    await db.transaction([
      { sql: migrations[version] },
      { sql: `PRAGMA user_version = ${version + 1}` },
    ]);
  }
}
