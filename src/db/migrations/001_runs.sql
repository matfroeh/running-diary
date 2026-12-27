-- Units: metres, seconds, beats per minute, steps per minute.
-- Calendar days are text (YYYY-MM-DD), points in time are UTC (ISO 8601).

CREATE TABLE workout_types (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  counts_in_stats INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL
);

CREATE TABLE runs (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  local_date TEXT NOT NULL,
  started_at TEXT,
  title TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  workout_type_id TEXT REFERENCES workout_types (id) ON DELETE SET NULL,
  effort INTEGER CHECK (effort BETWEEN 1 AND 10),
  distance REAL NOT NULL,
  duration REAL NOT NULL,   -- without breaks
  total_time REAL NOT NULL, -- with breaks
  heart_rate INTEGER,
  cadence INTEGER,
  ascent REAL,
  source TEXT NOT NULL      -- fit, gpx
);
CREATE INDEX runs_local_date ON runs (local_date);

CREATE TABLE laps (
  run_id TEXT NOT NULL REFERENCES runs (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  distance REAL NOT NULL,
  duration REAL NOT NULL,
  heart_rate INTEGER,
  PRIMARY KEY (run_id, position)
);

INSERT INTO workout_types (id, name, counts_in_stats, position) VALUES
  ('easy', 'Easy Run', 1, 1),
  ('recovery', 'Recovery Run', 1, 2),
  ('long', 'Long Run', 1, 3),
  ('sub-threshold', 'Sub-Threshold', 1, 4),
  ('threshold', 'Threshold', 1, 5),
  ('tempo', 'Tempo Run', 1, 6),
  ('interval', 'Interval Workout', 1, 7),
  ('fartlek', 'Fartlek', 1, 8),
  ('steady', 'Steady State', 1, 9),
  ('progression', 'Progression Run', 1, 10),
  ('race', 'Race Day', 1, 11),
  ('cross-training', 'Cross Training', 0, 12),
  ('rest', 'Rest Day', 0, 13);
