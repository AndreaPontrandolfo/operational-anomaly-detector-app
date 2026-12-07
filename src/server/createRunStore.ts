import type { DatabaseSync } from "node:sqlite";
import * as z from "zod";
import { computeFalsePositiveRate } from "@/engine/computeFalsePositiveRate";
import {
  type AnalysisRun,
  AnalysisRunSchema,
  type RunSummary,
  RunSummarySchema,
} from "@/engine/schemas";
import { createDatabase } from "./createDatabase";

export interface RunStore {
  deleteRun: (id: string) => Promise<boolean>;
  getRun: (id: string) => Promise<AnalysisRun | null>;
  listFullRuns: () => Promise<AnalysisRun[]>;
  listRuns: () => Promise<RunSummary[]>;
  saveRun: (run: AnalysisRun) => Promise<void>;
}

interface RunSummaryRow {
  ai_mode: string;
  anomaly_count: number;
  created_at: string;
  false_positive_rate: number | null;
  id: string;
  name: string;
  quarantined_count: number;
  sample_id: string | null;
  source: string;
  total_rows: number;
  updated_at: string;
}

interface PayloadRow {
  payload_json: string;
}

const runIdSchema = z.uuid();

const parseRunId = (id: string): string => {
  const parsed = runIdSchema.safeParse(id);

  if (!parsed.success) {
    throw new Error(`Invalid run id "${id}".`);
  }

  return parsed.data;
};

const isUnreadableRun = (error: unknown): boolean => {
  return error instanceof SyntaxError || error instanceof z.ZodError;
};

const toSummary = (row: RunSummaryRow): RunSummary => {
  return RunSummarySchema.parse({
    aiMode: row.ai_mode,
    anomalyCount: row.anomaly_count,
    createdAt: row.created_at,
    falsePositiveRate: row.false_positive_rate,
    id: row.id,
    name: row.name,
    quarantinedCount: row.quarantined_count,
    ...(row.sample_id === null ? {} : { sampleId: row.sample_id }),
    source: row.source,
    totalRows: row.total_rows,
    updatedAt: row.updated_at,
  });
};

const parseStoredRun = (payloadJson: string): AnalysisRun | null => {
  try {
    return AnalysisRunSchema.parse(JSON.parse(payloadJson));
  } catch (error) {
    if (isUnreadableRun(error)) {
      return null;
    }

    throw error;
  }
};

export const createRunStore = (
  // Positional so callers pass a database rather than an options object.
  // eslint-disable-next-line fsecond/prefer-destructured-optionals -- public contract is a positional database
  database: DatabaseSync = createDatabase(),
): RunStore => {
  const selectSummary = database.prepare(`
    SELECT
      id,
      name,
      source,
      sample_id,
      created_at,
      updated_at,
      total_rows,
      quarantined_count,
      anomaly_count,
      ai_mode,
      false_positive_rate
    FROM runs
    ORDER BY updated_at DESC
  `);
  const selectPayloads = database.prepare(`
    SELECT payload_json
    FROM runs
    ORDER BY created_at ASC, id ASC
  `);
  const selectOne = database.prepare(
    "SELECT payload_json FROM runs WHERE id = ?",
  );
  const deleteOne = database.prepare("DELETE FROM runs WHERE id = ?");
  const upsert = database.prepare(`
    INSERT INTO runs (
      id,
      name,
      source,
      sample_id,
      created_at,
      updated_at,
      total_rows,
      quarantined_count,
      anomaly_count,
      ai_mode,
      false_positive_rate,
      payload_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      source = excluded.source,
      sample_id = excluded.sample_id,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at,
      total_rows = excluded.total_rows,
      quarantined_count = excluded.quarantined_count,
      anomaly_count = excluded.anomaly_count,
      ai_mode = excluded.ai_mode,
      false_positive_rate = excluded.false_positive_rate,
      payload_json = excluded.payload_json
  `);

  return {
    deleteRun: async (id: string): Promise<boolean> => {
      await Promise.resolve();
      const result = deleteOne.run(parseRunId(id));

      return Number(result.changes) > 0;
    },
    getRun: async (id: string): Promise<AnalysisRun | null> => {
      await Promise.resolve();
      const row = selectOne.get(parseRunId(id)) as unknown as
        PayloadRow | undefined;

      if (row === undefined) {
        return null;
      }

      return parseStoredRun(row.payload_json);
    },
    listFullRuns: async (): Promise<AnalysisRun[]> => {
      await Promise.resolve();
      const rows = selectPayloads.all() as unknown as PayloadRow[];

      return rows.flatMap((row) => {
        const run = parseStoredRun(row.payload_json);

        return run === null ? [] : [run];
      });
    },
    listRuns: async (): Promise<RunSummary[]> => {
      await Promise.resolve();
      const rows = selectSummary.all() as unknown as RunSummaryRow[];

      return rows.map((row) => toSummary(row));
    },
    saveRun: async (run: AnalysisRun): Promise<void> => {
      await Promise.resolve();
      const stored = AnalysisRunSchema.parse(run);
      const id = parseRunId(stored.id);
      const falsePositiveRate = computeFalsePositiveRate(
        stored.triage,
        stored.anomalies,
      );

      upsert.run(
        id,
        stored.name,
        stored.source,
        stored.sampleId ?? null,
        stored.createdAt,
        stored.updatedAt,
        stored.dataQuality.totalRows,
        stored.dataQuality.quarantinedCount,
        stored.anomalies.length,
        stored.synthesis.audit.mode,
        falsePositiveRate,
        JSON.stringify(stored),
      );
    },
  };
};
