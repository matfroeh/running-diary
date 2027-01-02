import type { Database } from "./database";

export type TrainingBlock = { id: string; title: string; goal: string; startDate: string; endDate: string };

const SELECT_BLOCK = "SELECT id, title, goal, start_date AS startDate, end_date AS endDate FROM training_blocks";

/** Newest first. */
export const listBlocks = (db: Database) => db.query<TrainingBlock>(`${SELECT_BLOCK} ORDER BY start_date DESC`);

export const getBlock = async (db: Database, id: string): Promise<TrainingBlock | undefined> =>
  (await db.query<TrainingBlock>(`${SELECT_BLOCK} WHERE id = ?`, [id]))[0];

/** The block a run on this day belongs to. If blocks overlap, the one that started last. */
export const findBlock = (blocks: TrainingBlock[], day: string) =>
  blocks
    .filter((block) => block.startDate <= day && day <= block.endDate)
    .sort((a, b) => b.startDate.localeCompare(a.startDate))[0];

/** Creates a block (id null) or changes it. Its runs follow when the dates change. */
export async function saveBlock(db: Database, id: string | null, block: Omit<TrainingBlock, "id">) {
  const before = id ? await getBlock(db, id) : undefined;
  const blockId = id ?? crypto.randomUUID();
  const now = new Date().toISOString();
  const { title, goal, startDate, endDate } = block;
  const save = before
    ? {
        sql: "UPDATE training_blocks SET title = ?, goal = ?, start_date = ?, end_date = ?, updated_at = ? WHERE id = ?",
        params: [title, goal, startDate, endDate, now, blockId],
      }
    : {
        sql: "INSERT INTO training_blocks (title, goal, start_date, end_date, updated_at, id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        params: [title, goal, startDate, endDate, now, blockId, now],
      };
  const haveDatesChanged = before?.startDate !== startDate || before?.endDate !== endDate;
  await db.transaction([
    save,
    ...(haveDatesChanged
      ? [
          {
            sql: "UPDATE runs SET training_block_id = NULL WHERE training_block_id = ? AND local_date NOT BETWEEN ? AND ?",
            params: [blockId, startDate, endDate],
          },
          {
            sql: "UPDATE runs SET training_block_id = ? WHERE training_block_id IS NULL AND local_date BETWEEN ? AND ?",
            params: [blockId, startDate, endDate],
          },
        ]
      : []),
  ]);
  return blockId;
}

/** The runs stay, they just no longer belong to a block. */
export const deleteBlock = (db: Database, id: string) =>
  db.transaction([{ sql: "DELETE FROM training_blocks WHERE id = ?", params: [id] }]);
