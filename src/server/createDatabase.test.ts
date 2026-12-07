import { describe, expect, test } from "vitest";
import { createDatabase } from "./createDatabase";

describe("createDatabase", () => {
  test("initializes the runs and settings tables with expected columns", () => {
    const database = createDatabase(":memory:");
    const tables = database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as unknown as { name: string }[];
    const runColumns = database
      .prepare("PRAGMA table_info(runs)")
      .all() as unknown as { name: string }[];

    expect(tables.map((table) => table.name)).toStrictEqual(
      expect.arrayContaining(["runs", "settings"]),
    );
    expect(runColumns.map((column) => column.name)).toStrictEqual(
      expect.arrayContaining([
        "id",
        "name",
        "source",
        "total_rows",
        "malformed_count",
        "anomaly_count",
        "false_positive_rate",
        "payload_json",
      ]),
    );
    database.close();
  });
});
