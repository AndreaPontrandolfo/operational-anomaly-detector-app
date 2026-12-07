import {
  type AnalysisRun,
  type HistoricOverview,
  HistoricOverviewSchema,
  type RuleId,
} from "./schemas";

const ruleIds = [
  "DUPLICATE_TRANSACTION",
  "ABNORMAL_TRANSACTION",
  "TOO_MANY_EVENTS",
  "REPEATED_FAILURES",
] as const satisfies readonly RuleId[];

const trendLabel = (createdAt: string, seen: Map<string, number>): string => {
  const dateLabel = createdAt.slice(0, 10);
  const nextCount = (seen.get(dateLabel) ?? 0) + 1;

  seen.set(dateLabel, nextCount);

  if (nextCount === 1) {
    return dateLabel;
  }

  return `${dateLabel} #${String(nextCount)}`;
};

export const computeHistoricOverview = (
  runs: readonly AnalysisRun[],
): HistoricOverview => {
  const chronological = [...runs].toSorted((left, right) =>
    left.createdAt.localeCompare(right.createdAt),
  );
  const seenLabels = new Map<string, number>();
  const ruleCounts = new Map<
    RuleId,
    { confirmed: number; count: number; falsePositive: number }
  >(
    ruleIds.map((rule) => [rule, { confirmed: 0, count: 0, falsePositive: 0 }]),
  );
  let confirmed = 0;
  let falsePositives = 0;
  let totalQuarantinedRows = 0;
  let totalRowsAnalyzed = 0;

  const trends = chronological.map((run) => {
    totalRowsAnalyzed = totalRowsAnalyzed + run.dataQuality.totalRows;
    totalQuarantinedRows =
      totalQuarantinedRows + run.dataQuality.quarantinedCount;

    for (const anomaly of run.anomalies) {
      const counts = ruleCounts.get(anomaly.rule);

      if (counts === undefined) {
        continue;
      }

      counts.count = counts.count + 1;
      const status = run.triage[anomaly.id]?.status;

      if (status === "confirmed") {
        counts.confirmed = counts.confirmed + 1;
        confirmed = confirmed + 1;
      }

      if (status === "false_positive") {
        counts.falsePositive = counts.falsePositive + 1;
        falsePositives = falsePositives + 1;
      }
    }

    return {
      anomalies: run.anomalies.length,
      createdAt: run.createdAt,
      label: trendLabel(run.createdAt, seenLabels),
      quarantinedRows: run.dataQuality.quarantinedCount,
      runId: run.id,
      runName: run.name,
      validRows: run.dataQuality.validRows,
    };
  });
  const labeled = confirmed + falsePositives;

  return HistoricOverviewSchema.parse({
    overallFalsePositiveRate: labeled === 0 ? null : falsePositives / labeled,
    ruleDistribution: ruleIds.map((rule) => {
      const counts = ruleCounts.get(rule);

      return {
        confirmed: counts?.confirmed ?? 0,
        count: counts?.count ?? 0,
        falsePositive: counts?.falsePositive ?? 0,
        rule,
      };
    }),
    runCount: runs.length,
    totalAnomalies: trends.reduce((sum, point) => sum + point.anomalies, 0),
    totalQuarantinedRows,
    totalRowsAnalyzed,
    trends,
  });
};
