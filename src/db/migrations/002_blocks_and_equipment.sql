CREATE TABLE training_blocks (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  title TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  CHECK (start_date <= end_date)
);

-- Blocks can overlap, so the dates alone do not tell to which block a run belongs
ALTER TABLE runs ADD COLUMN training_block_id TEXT REFERENCES training_blocks (id) ON DELETE SET NULL;
CREATE INDEX runs_training_block ON runs (training_block_id);

CREATE TABLE equipment (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT '',
  brand TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  in_use_since TEXT,
  is_retired INTEGER NOT NULL DEFAULT 0,
  base_distance REAL NOT NULL DEFAULT 0, -- used before the first run in this app
  base_duration REAL NOT NULL DEFAULT 0
);

CREATE TABLE run_equipment (
  run_id TEXT NOT NULL REFERENCES runs (id) ON DELETE CASCADE,
  equipment_id TEXT NOT NULL REFERENCES equipment (id) ON DELETE CASCADE,
  PRIMARY KEY (run_id, equipment_id)
);
CREATE INDEX run_equipment_equipment ON run_equipment (equipment_id);
