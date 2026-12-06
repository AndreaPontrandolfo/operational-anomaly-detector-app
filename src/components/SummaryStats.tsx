import type { ReactElement } from "react";
import { Paper, SimpleGrid, Stat } from "@mantine/core";
import { computeFalsePositiveRate } from "@/engine/computeFalsePositiveRate";
import type { AnalysisRun } from "@/engine/schemas";

interface SummaryStatsProps {
  loading: boolean;
  run: AnalysisRun;
}

export const SummaryStats = ({
  loading,
  run,
}: SummaryStatsProps): ReactElement => {
  const falsePositiveRate = computeFalsePositiveRate(run.triage, run.anomalies);
  const issueColor = run.dataQuality.quarantinedCount > 0 ? "yellow" : "green";
  const anomalyColor = run.anomalies.length > 0 ? "red" : "green";

  return (
    <SimpleGrid cols={{ base: 1, lg: 4, sm: 2 }}>
      <Paper withBorder p="md" radius="md">
        <Stat
          animate
          thousandSeparator
          color="blue"
          label="Rows Analyzed"
          loading={loading}
          value={run.dataQuality.totalRows}
        />
      </Paper>
      <Paper withBorder p="md" radius="md">
        <Stat
          animate
          thousandSeparator
          color={issueColor}
          label="Data Quality Issues"
          loading={loading}
          value={run.dataQuality.quarantinedCount}
        />
      </Paper>
      <Paper withBorder p="md" radius="md">
        <Stat
          animate
          thousandSeparator
          color={anomalyColor}
          label="Anomalies Flagged"
          loading={loading}
          value={run.anomalies.length}
        />
      </Paper>
      <Paper withBorder p="md" radius="md">
        {falsePositiveRate === null ? (
          <Stat
            animate
            thousandSeparator
            color="gray"
            label="False-Positive Rate"
            loading={loading}
            value="N/A"
          />
        ) : (
          <Stat
            animate
            thousandSeparator
            color="orange"
            decimalScale={1}
            label="False-Positive Rate"
            loading={loading}
            suffix="%"
            value={falsePositiveRate * 100}
          />
        )}
      </Paper>
    </SimpleGrid>
  );
};
