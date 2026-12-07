import type { ReactElement } from "react";
import { DataList, Loader, Paper, Stack, Title } from "@mantine/core";
import { computeFalsePositiveRate } from "@/engine/computeFalsePositiveRate";
import type { AnalysisRun } from "@/engine/schemas";

interface SummaryStatsProps {
  loading: boolean;
  run: AnalysisRun;
}

const presetLabels = {
  clean_baseline: "Clean Baseline",
  corrupted_feed: "Corrupted Feed",
  incident_burst: "Incident Burst",
} as const;

const formatPreset = (sampleId: string | undefined): string => {
  if (sampleId !== undefined && Object.hasOwn(presetLabels, sampleId)) {
    return presetLabels[sampleId as keyof typeof presetLabels];
  }

  return "None";
};

const formatCount = (value: number): string => value.toLocaleString();

const formatFalsePositiveRate = (falsePositiveRate: number | null): string => {
  if (falsePositiveRate === null) {
    return "N/A";
  }

  return `${(falsePositiveRate * 100).toFixed(1)}%`;
};

export const SummaryStats = ({
  loading,
  run,
}: SummaryStatsProps): ReactElement => {
  const falsePositiveRate = computeFalsePositiveRate(run.triage, run.anomalies);

  return (
    <Paper withBorder p="sm">
      <Stack gap="sm">
        <Title order={3}>Summary</Title>
        {loading ? (
          <Loader />
        ) : (
          <DataList orientation="vertical" size="lg">
            <DataList.Item>
              <DataList.ItemLabel>Preset</DataList.ItemLabel>
              <DataList.ItemValue>
                {formatPreset(run.sampleId)}
              </DataList.ItemValue>
            </DataList.Item>
            <DataList.Item>
              <DataList.ItemLabel>Rows Analyzed</DataList.ItemLabel>
              <DataList.ItemValue>
                {formatCount(run.dataQuality.totalRows)}
              </DataList.ItemValue>
            </DataList.Item>
            <DataList.Item>
              <DataList.ItemLabel>Data Quality Issues</DataList.ItemLabel>
              <DataList.ItemValue>
                {formatCount(run.dataQuality.quarantinedCount)}
              </DataList.ItemValue>
            </DataList.Item>
            <DataList.Item>
              <DataList.ItemLabel>Anomalies Flagged</DataList.ItemLabel>
              <DataList.ItemValue>
                {formatCount(run.anomalies.length)}
              </DataList.ItemValue>
            </DataList.Item>
            <DataList.Item>
              <DataList.ItemLabel>False-Positive Rate</DataList.ItemLabel>
              <DataList.ItemValue>
                {formatFalsePositiveRate(falsePositiveRate)}
              </DataList.ItemValue>
            </DataList.Item>
          </DataList>
        )}
      </Stack>
    </Paper>
  );
};
