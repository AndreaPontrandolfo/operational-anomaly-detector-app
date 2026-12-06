import { randomUUID } from "node:crypto";
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  unlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import * as z from "zod";
import { computeFalsePositiveRate } from "@/engine/computeFalsePositiveRate";
import {
  type AnalysisRun,
  AnalysisRunSchema,
  type RunSummary,
  RunSummarySchema,
} from "@/engine/schemas";

export interface RunStore {
  deleteRun: (id: string) => Promise<boolean>;
  getRun: (id: string) => Promise<AnalysisRun | null>;
  listRuns: () => Promise<RunSummary[]>;
  saveRun: (run: AnalysisRun) => Promise<void>;
}

const isNodeError = (error: unknown): error is NodeJS.ErrnoException => {
  return error instanceof Error && "code" in error;
};

const isMissingFile = (error: unknown): boolean => {
  return isNodeError(error) && error.code === "ENOENT";
};

const isUnreadableRun = (error: unknown): boolean => {
  return error instanceof SyntaxError || error instanceof z.ZodError;
};

const runIdSchema = z.uuid();

const parseRunId = (id: string): string => {
  const parsed = runIdSchema.safeParse(id);

  if (!parsed.success) {
    throw new Error(`Invalid run id "${id}".`);
  }

  return parsed.data;
};

const runFilePath = (baseDir: string, id: string): string => {
  return join(baseDir, `${parseRunId(id)}.json`);
};

const readStoredRun = async (filePath: string): Promise<AnalysisRun | null> => {
  let raw: string;

  try {
    raw = await readFile(filePath, "utf8");
  } catch (error) {
    if (isMissingFile(error)) {
      return null;
    }

    throw error;
  }

  try {
    return AnalysisRunSchema.parse(JSON.parse(raw));
  } catch (error) {
    if (isUnreadableRun(error)) {
      return null;
    }

    throw error;
  }
};

/**
 * RunSummarySchema requires a number, while an untriaged run has no rate yet.
 */
const falsePositiveRateFor = (run: AnalysisRun): number => {
  return computeFalsePositiveRate(run.triage, run.anomalies) ?? 0;
};

const toRunSummary = (run: AnalysisRun): RunSummary => {
  return RunSummarySchema.parse({
    aiMode: run.synthesis.audit.mode,
    anomalyCount: run.anomalies.length,
    createdAt: run.createdAt,
    falsePositiveRate: falsePositiveRateFor(run),
    id: run.id,
    name: run.name,
    quarantinedCount: run.dataQuality.quarantinedCount,
    source: run.source,
    totalRows: run.dataQuality.totalRows,
    updatedAt: run.updatedAt,
  });
};

const listStoredRuns = async (baseDir: string): Promise<AnalysisRun[]> => {
  let fileNames: string[];

  try {
    fileNames = await readdir(baseDir);
  } catch (error) {
    if (isMissingFile(error)) {
      return [];
    }

    throw error;
  }

  const runs = await Promise.all(
    fileNames
      .filter((fileName) => fileName.endsWith(".json"))
      .map(async (fileName) => readStoredRun(join(baseDir, fileName))),
  );

  return runs.filter((run): run is AnalysisRun => run !== null);
};

export const createRunStore = (
  // Positional so callers pass a directory path rather than an options object.
  // eslint-disable-next-line fsecond/prefer-destructured-optionals -- public contract is a positional directory
  baseDir: string = join(process.cwd(), "data", "runs"),
): RunStore => {
  return {
    deleteRun: async (id: string): Promise<boolean> => {
      try {
        await unlink(runFilePath(baseDir, id));

        return true;
      } catch (error) {
        if (isMissingFile(error)) {
          return false;
        }

        throw error;
      }
    },
    getRun: async (id: string): Promise<AnalysisRun | null> => {
      return readStoredRun(runFilePath(baseDir, id));
    },
    listRuns: async (): Promise<RunSummary[]> => {
      const runs = await listStoredRuns(baseDir);

      return runs
        .toSorted((left, right) =>
          right.updatedAt.localeCompare(left.updatedAt),
        )
        .map((run) => toRunSummary(run));
    },
    saveRun: async (run: AnalysisRun): Promise<void> => {
      const stored = AnalysisRunSchema.parse(run);
      const targetPath = runFilePath(baseDir, stored.id);
      const temporaryPath = `${targetPath}.${randomUUID()}.tmp`;

      await mkdir(baseDir, { recursive: true });

      try {
        await writeFile(temporaryPath, `${JSON.stringify(stored)}\n`, "utf8");
        await rename(temporaryPath, targetPath);
      } catch (error) {
        await rm(temporaryPath, { force: true });

        throw error;
      }
    },
  };
};
