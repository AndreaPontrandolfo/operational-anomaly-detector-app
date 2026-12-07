import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, test } from "vitest";
import { createDatabase } from "./createDatabase";

describe("createDatabase", () => {
  test("renames stored quarantine fields to malformed rows", () => {
    const directory = mkdtempSync(join(tmpdir(), "nurtigo-db-"));
    const dbPath = join(directory, "app.db");
    const legacy = new DatabaseSync(dbPath);

    legacy.exec(`
      CREATE TABLE runs (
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
      )
    `);
    legacy
      .prepare(
        `INSERT INTO runs (
          id, name, source, sample_id, created_at, updated_at, total_rows,
          quarantined_count, anomaly_count, ai_mode, false_positive_rate, payload_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        "11111111-1111-4111-8111-111111111111",
        "Legacy run",
        "upload",
        null,
        "2026-06-01T00:00:00.000Z",
        "2026-06-01T00:00:00.000Z",
        10,
        2,
        0,
        "demo",
        null,
        JSON.stringify({
          dataQuality: {
            quarantinedCount: 2,
            quarantinedRows: [],
          },
          triage: {
            "ANM-001": { status: "investigate" },
          },
          synthesis: {
            content: {
              data_limitations: ["2 rows were quarantined for Legacy run."],
              measured_facts: [
                {
                  statement:
                    "Quarantine reason INVALID_TIMESTAMP was counted 2 times.",
                },
              ],
            },
          },
        }),
      );
    legacy.close();

    const database = createDatabase(dbPath);
    const columns = database
      .prepare("PRAGMA table_info(runs)")
      .all() as unknown as { name: string }[];
    const row = database
      .prepare("SELECT malformed_count, payload_json FROM runs")
      .get() as unknown as {
      malformed_count: number;
      payload_json: string;
    };

    expect(columns.map((column) => column.name)).toContain("malformed_count");
    expect(columns.map((column) => column.name)).not.toContain(
      "quarantined_count",
    );
    expect(row.malformed_count).toBe(2);
    expect(row.payload_json).toContain('"malformedCount":2');
    expect(row.payload_json).toContain('"malformedRows":[]');
    expect(row.payload_json).toContain(
      "2 malformed rows were excluded for Legacy run.",
    );
    expect(row.payload_json).toContain(
      "Malformed-row reason INVALID_TIMESTAMP was counted 2 times.",
    );
    expect(row.payload_json).toContain('"status":"under_scrutiny"');
    expect(row.payload_json).not.toContain("quarantin");
    expect(row.payload_json).not.toContain("investigate");
    database.close();
  });
});
