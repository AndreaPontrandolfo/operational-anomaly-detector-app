import { computeFalsePositiveRate } from "@/engine/computeFalsePositiveRate";
import type { AnalysisRun, RunSummary } from "@/engine/schemas";

export const toRunSummary = (run: AnalysisRun): RunSummary => {
  return {
    aiMode: run.synthesis.audit.mode,
    anomalyCount: run.anomalies.length,
    createdAt: run.createdAt,
    falsePositiveRate: computeFalsePositiveRate(run.triage, run.anomalies),
    id: run.id,
    name: run.name,
    quarantinedCount: run.dataQuality.quarantinedCount,
    ...(run.sampleId === undefined ? {} : { sampleId: run.sampleId }),
    source: run.source,
    totalRows: run.dataQuality.totalRows,
    updatedAt: run.updatedAt,
  };
};
