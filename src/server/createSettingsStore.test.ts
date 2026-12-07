import { describe, expect, test } from "vitest";
import { DEFAULT_THRESHOLDS, type RuleThresholds } from "@/engine/schemas";
import { createDatabase } from "./createDatabase";
import { createSettingsStore } from "./createSettingsStore";

describe("createSettingsStore", () => {
  test("returns default thresholds when no settings row exists", async () => {
    const store = createSettingsStore(createDatabase(":memory:"));

    await expect(store.getThresholds()).resolves.toStrictEqual(
      DEFAULT_THRESHOLDS,
    );
  });

  test("saves thresholds and reads them back", async () => {
    const store = createSettingsStore(createDatabase(":memory:"));
    const nextThresholds: RuleThresholds = {
      ...DEFAULT_THRESHOLDS,
      abnormalHardCap: 25_000,
    };

    await expect(store.saveThresholds(nextThresholds)).resolves.toStrictEqual(
      nextThresholds,
    );
    await expect(store.getThresholds()).resolves.toStrictEqual(nextThresholds);
  });
});
