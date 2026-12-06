import { computeFalsePositiveRate } from "./computeFalsePositiveRate";
import type { AnalysisRun } from "./schemas";

export const buildJsonReport = (run: AnalysisRun): string => {
  const falsePositiveRate = computeFalsePositiveRate(run.triage, run.anomalies);
  const snapshot = {
    anomalies: run.anomalies,
    createdAt: run.createdAt,
    dataQuality: run.dataQuality,
    falsePositiveRate,
    id: run.id,
    name: run.name,
    source: run.source,
    synthesis: run.synthesis,
    thresholds: run.thresholds,
    timelineBuckets: run.timelineBuckets,
    triage: run.triage,
    updatedAt: run.updatedAt,
  };

  if (run.sampleId === undefined) {
    return `${JSON.stringify(snapshot, null, 2)}\n`;
  }

  return `${JSON.stringify(
    {
      ...snapshot,
      sampleId: run.sampleId,
    },
    null,
    2,
  )}\n`;
};
