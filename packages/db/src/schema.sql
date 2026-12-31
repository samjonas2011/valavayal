-- VALA VAYAL local database schema

CREATE TABLE IF NOT EXISTS fields (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  crop TEXT NOT NULL,
  acres REAL NOT NULL,
  width_m REAL NOT NULL,
  height_m REAL NOT NULL,
  grid_rows INTEGER NOT NULL,
  grid_cols INTEGER NOT NULL,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  root_depth_cm REAL NOT NULL DEFAULT 30,
  field_capacity REAL NOT NULL DEFAULT 0.35,
  wilting_point REAL NOT NULL DEFAULT 0.12,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  field_id INTEGER NOT NULL REFERENCES fields(id) ON DELETE CASCADE,
  threshold REAL NOT NULL DEFAULT 0.3,
  weather_start TEXT,
  weather_end TEXT,
  summary_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_runs_field ON runs(field_id);

CREATE TABLE IF NOT EXISTS models (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  onnx_path TEXT NOT NULL,
  f1 REAL NOT NULL,
  features_json TEXT NOT NULL,
  target TEXT NOT NULL,
  rows INTEGER NOT NULL,
  trained_at TEXT NOT NULL DEFAULT (datetime('now')),
  is_active INTEGER NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_models_name_version ON models(name, version);