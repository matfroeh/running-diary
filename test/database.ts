import { DatabaseSync } from "node:sqlite";
import type { Database } from "../src/db/database";

/** Database in memory with the same behaviour as src-tauri/src/db.rs. */
export function testDatabase(): Database {
  const sqlite = new DatabaseSync(":memory:"); // foreign keys are on by default
  return {
    query: async (sql, params = []) => sqlite.prepare(sql).all(...params) as never,
    transaction: async (statements) => {
      sqlite.exec("BEGIN");
      try {
        for (const { sql, params = [] } of statements)
          params.length ? sqlite.prepare(sql).run(...params) : sqlite.exec(sql);
        sqlite.exec("COMMIT");
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
}
