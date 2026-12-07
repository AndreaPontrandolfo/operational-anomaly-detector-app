import type { DatabaseSync } from "node:sqlite";
import {
  DEFAULT_THRESHOLDS,
  type RuleThresholds,
  RuleThresholdsSchema,
} from "@/engine/schemas";
import { createDatabase } from "./createDatabase";

export interface SettingsStore {
  getThresholds: () => Promise<RuleThresholds>;
  saveThresholds: (thresholds: RuleThresholds) => Promise<RuleThresholds>;
}

const settingsKey = "rule_thresholds";

interface SettingsRow {
  value_json: string;
}

export const createSettingsStore = (
  // Positional so callers pass a database rather than an options object.
  // eslint-disable-next-line fsecond/prefer-destructured-optionals -- public contract is a positional database
  database: DatabaseSync = createDatabase(),
): SettingsStore => {
  const selectThresholds = database.prepare(
    "SELECT value_json FROM settings WHERE key = ?",
  );
  const upsertThresholds = database.prepare(`
    INSERT INTO settings (key, value_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      value_json = excluded.value_json,
      updated_at = excluded.updated_at
  `);

  return {
    getThresholds: (): Promise<RuleThresholds> => {
      const row = selectThresholds.get(settingsKey) as unknown as
        SettingsRow | undefined;

      if (row === undefined) {
        return Promise.resolve(DEFAULT_THRESHOLDS);
      }

      return Promise.resolve(
        RuleThresholdsSchema.parse(JSON.parse(row.value_json)),
      );
    },
    saveThresholds: (thresholds: RuleThresholds): Promise<RuleThresholds> => {
      const stored = RuleThresholdsSchema.parse(thresholds);

      upsertThresholds.run(
        settingsKey,
        JSON.stringify(stored),
        new Date().toISOString(),
      );

      return Promise.resolve(stored);
    },
  };
};
