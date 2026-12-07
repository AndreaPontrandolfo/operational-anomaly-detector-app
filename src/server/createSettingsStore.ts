import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  DEFAULT_THRESHOLDS,
  type RuleThresholds,
  RuleThresholdsSchema,
} from "@/engine/schemas";

export interface SettingsStore {
  getThresholds: () => Promise<RuleThresholds>;
  saveThresholds: (thresholds: RuleThresholds) => Promise<RuleThresholds>;
}

const isMissingFile = (error: unknown): boolean => {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
};

const readThresholds = async (filePath: string): Promise<RuleThresholds> => {
  let raw: string;

  try {
    raw = await readFile(filePath, "utf8");
  } catch (error) {
    if (isMissingFile(error)) {
      return DEFAULT_THRESHOLDS;
    }

    throw error;
  }

  return RuleThresholdsSchema.parse(JSON.parse(raw));
};

export const createSettingsStore = (
  // Positional so callers pass a file path rather than an options object.
  // eslint-disable-next-line fsecond/prefer-destructured-optionals -- public contract is a positional file path
  filePath: string = join(process.cwd(), "data", "settings.json"),
): SettingsStore => {
  return {
    getThresholds: async (): Promise<RuleThresholds> =>
      readThresholds(filePath),
    saveThresholds: async (
      thresholds: RuleThresholds,
    ): Promise<RuleThresholds> => {
      const stored = RuleThresholdsSchema.parse(thresholds);
      const temporaryPath = `${filePath}.${randomUUID()}.tmp`;

      await mkdir(dirname(filePath), { recursive: true });

      try {
        await writeFile(temporaryPath, `${JSON.stringify(stored)}\n`, "utf8");
        await rename(temporaryPath, filePath);
      } catch (error) {
        await rm(temporaryPath, { force: true });

        throw error;
      }

      return stored;
    },
  };
};
