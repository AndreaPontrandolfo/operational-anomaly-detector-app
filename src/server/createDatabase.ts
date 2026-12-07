import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const schemaSql = `
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source TEXT NOT NULL,
  sample_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  total_rows INTEGER NOT NULL,
  quarantined_count INTEGER NOT NULL,
  anomaly_count INTEGER NOT NULL,
  ai_mode TEXT NOT NULL,
  false_positive_rate REAL,
  payload_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS runs_updated_at_desc ON runs (updated_at DESC);
CREATE INDEX IF NOT EXISTS runs_created_at_asc ON runs (created_at ASC);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

export const createDatabase = (
  // Positional so callers pass a path or ":memory:" rather than an options object.
  // eslint-disable-next-line fsecond/prefer-destructured-optionals -- public contract is a positional path
  dbPath: string = join(process.cwd(), "data", "app.db"),
): DatabaseSync => {
  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }

  const database = new DatabaseSync(dbPath);

  if (dbPath !== ":memory:") {
    database.exec("PRAGMA journal_mode = WAL");
  }

  database.exec(schemaSql);

  return database;
};
