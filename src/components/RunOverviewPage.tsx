import type { ReactElement } from "react";
import { Paper, SimpleGrid, Stack, Text, Title } from "@mantine/core";
import { AnomaliesTable } from "@/components/AnomaliesTable";
import { AnomalyBadgeList } from "@/components/AnomalyBadgeList";
import { AnomalyCharts } from "@/components/AnomalyCharts";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { DataQualityPanel } from "@/components/DataQualityPanel";
import { RunRulesSummary } from "@/components/RunRulesSummary";
import { SummaryStats } from "@/components/SummaryStats";
import { SynthesisPanel } from "@/components/SynthesisPanel";
import type { AnalysisRun, MeasuredFact } from "@/engine/schemas";

interface RunOverviewPageProps {
  onSelectAnomaly: (anomalyId: string) => void;
  run: AnalysisRun;
}

const renderVerifiedFacts = (
  facts: readonly MeasuredFact[],
  onSelectAnomaly: (anomalyId: string) => void,
): ReactElement => {
  return (
    <Paper withBorder p="md" radius="md">
      <Stack gap="sm">
        <Title order={3}>Verified Facts</Title>
        {facts.length === 0 ? (
          <Text c="dimmed" size="sm">
            No verified facts were recorded.
          </Text>
        ) : (
          facts.map((fact) => {
            return (
              <Paper
                withBorder
                p="xs"
                key={`${fact.statement}::${fact.anomaly_ids.join(",")}`}
              >
                <Stack gap={6}>
                  <AnomalyBadgeList
                    anomalyIds={fact.anomaly_ids}
                    onSelectAnomaly={onSelectAnomaly}
                  />
                  <Text>{fact.statement}</Text>
                </Stack>
              </Paper>
            );
          })
        )}
      </Stack>
    </Paper>
  );
};

export const RunOverviewPage = ({
  onSelectAnomaly,
  run,
}: RunOverviewPageProps): ReactElement => {
  const { anomalies, dataQuality, id, synthesis, thresholds, triage } = run;
  const measuredFacts = synthesis.content.measured_facts;

  return (
    <>
      <SummaryStats loading={false} run={run} />
      <RunRulesSummary thresholds={thresholds} />
      <AnomalyCharts run={run} />
      <SimpleGrid cols={{ base: 1, lg: 2 }}>
        {renderVerifiedFacts(measuredFacts, onSelectAnomaly)}
        <AppErrorBoundary>
          <SynthesisPanel
            synthesisAudit={synthesis.audit}
            synthesisContent={synthesis.content}
            onSelectAnomaly={onSelectAnomaly}
          />
        </AppErrorBoundary>
      </SimpleGrid>
      <AppErrorBoundary>
        <DataQualityPanel dataQuality={dataQuality} />
      </AppErrorBoundary>
      <Paper withBorder p="sm" radius="md">
        <Stack gap="sm">
          <Title order={2} size="h4">
            Anomalies
          </Title>
          <AppErrorBoundary>
            <AnomaliesTable
              key={id}
              anomalies={anomalies}
              loading={false}
              triage={triage}
              onSelectAnomaly={onSelectAnomaly}
            />
          </AppErrorBoundary>
        </Stack>
      </Paper>
    </>
  );
};
