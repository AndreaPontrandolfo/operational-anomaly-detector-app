import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { DEFAULT_THRESHOLDS, type RuleThresholds } from "@/engine/schemas";
import { createSettingsStore } from "./createSettingsStore";

const directories: string[] = [];

const createDirectory = async (): Promise<string> => {
  const directory = await mkdtemp(path.join(tmpdir(), "nurtigo-settings-"));

  directories.push(directory);

  return directory;
};

describe("createSettingsStore", () => {
  afterEach(async () => {
    await Promise.all(
      directories
        .splice(0)
        .map(async (directory) => rm(directory, { recursive: true })),
    );
  });

  test("returns default thresholds when the settings file is missing", async () => {
    const directory = await createDirectory();
    const store = createSettingsStore(path.join(directory, "settings.json"));

    await expect(store.getThresholds()).resolves.toStrictEqual(
      DEFAULT_THRESHOLDS,
    );
  });

  test("saves thresholds atomically and reads them back", async () => {
    const directory = await createDirectory();
    const filePath = path.join(directory, "nested", "settings.json");
    const store = createSettingsStore(filePath);
    const nextThresholds: RuleThresholds = {
      ...DEFAULT_THRESHOLDS,
      abnormalHardCap: 25_000,
    };

    await expect(store.saveThresholds(nextThresholds)).resolves.toStrictEqual(
      nextThresholds,
    );
    await expect(store.getThresholds()).resolves.toStrictEqual(nextThresholds);
    await expect(readFile(filePath, "utf8")).resolves.toContain(
      '"abnormalHardCap":25000',
    );
  });
});
