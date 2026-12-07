import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

interface TableColumn {
  name: string;
}

interface StoredPayloadRow {
  id: string;
  payload_json: string;
}

const renameStoredMalformedFields = (database: DatabaseSync): void => {
  const columns = database
    .prepare("PRAGMA table_info(runs)")
    .all() as unknown as TableColumn[];
  const names = new Set(columns.map((column) => column.name));

  if (names.has("quarantined_count")) {
    database.exec(
      "ALTER TABLE runs RENAME COLUMN quarantined_count TO malformed_count",
    );
  }

  const rows = database
    .prepare("SELECT id, payload_json FROM runs")
    .all() as unknown as StoredPayloadRow[];
  const updatePayload = database.prepare(
    "UPDATE runs SET payload_json = ? WHERE id = ?",
  );

  for (const row of rows) {
    const next = row.payload_json
      .replaceAll('"quarantinedCount"', '"malformedCount"')
      .replaceAll('"quarantinedRows"', '"malformedRows"')
      .replaceAll('"totalQuarantinedRows"', '"totalMalformedRows"')
      .replaceAll("Quarantine reason ", "Malformed-row reason ")
      .replaceAll(" rows were quarantined", " malformed rows were excluded")
      .replaceAll('"investigate"', '"under_scrutiny"');

    if (next !== row.payload_json) {
      updatePayload.run(next, row.id);
    }
  }
};

const schemaSql = `
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source TEXT NOT NULL,
  sample_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  total_rows INTEGER NOT NULL,
  malformed_count INTEGER NOT NULL,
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
  renameStoredMalformedFields(database);

  return database;
};
