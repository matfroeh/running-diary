import type { Database } from "./database";

export type EquipmentEdit = {
  name: string;
  type: string;
  brand: string;
  model: string;
  description: string;
  inUseSince: string | null;
  isRetired: 0 | 1;
  baseDistance: number;
};
/** The totals are calculated from the runs, so they are always correct. */
export type Equipment = EquipmentEdit & { id: string; distance: number; duration: number; runs: number };

const SELECT_EQUIPMENT = `
  SELECT equipment.id, name, equipment.type, brand, model, description, in_use_since AS inUseSince,
    is_retired AS isRetired, base_distance AS baseDistance,
    base_distance + coalesce(sum(runs.distance), 0) AS distance,
    base_duration + coalesce(sum(runs.duration), 0) AS duration, count(runs.id) AS runs
  FROM equipment
    LEFT JOIN run_equipment ON run_equipment.equipment_id = equipment.id
    LEFT JOIN runs ON runs.id = run_equipment.run_id`;

/** In use first, then by the date of the last run. */
export const listEquipment = (db: Database) =>
  db.query<Equipment>(`${SELECT_EQUIPMENT} GROUP BY equipment.id ORDER BY is_retired, max(runs.local_date) DESC, name`);

export const getEquipment = async (db: Database, id: string): Promise<Equipment | undefined> =>
  (await db.query<Equipment>(`${SELECT_EQUIPMENT} WHERE equipment.id = ? GROUP BY equipment.id`, [id]))[0];

export async function saveEquipment(db: Database, id: string | null, edit: EquipmentEdit) {
  const now = new Date().toISOString();
  const values = [
    edit.name, edit.type, edit.brand, edit.model, edit.description,
    edit.inUseSince, edit.isRetired, edit.baseDistance, now,
  ];
  await db.transaction([
    id
      ? {
          sql: `UPDATE equipment SET name = ?, type = ?, brand = ?, model = ?, description = ?,
                  in_use_since = ?, is_retired = ?, base_distance = ?, updated_at = ? WHERE id = ?`,
          params: [...values, id],
        }
      : {
          sql: `INSERT INTO equipment (name, type, brand, model, description, in_use_since, is_retired,
                  base_distance, updated_at, id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          params: [...values, crypto.randomUUID(), now],
        },
  ]);
}

export const deleteEquipment = (db: Database, id: string) =>
  db.transaction([{ sql: "DELETE FROM equipment WHERE id = ?", params: [id] }]);
