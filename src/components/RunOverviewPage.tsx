import type { ReactElement } from "react";
import {
  Badge,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { AnomaliesTable } from "@/components/AnomaliesTable";
import { AnomalyCharts } from "@/components/AnomalyCharts";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { DataQualityPanel } from "@/components/DataQualityPanel";
import { EvidenceDrawer } from "@/components/EvidenceDrawer";
import { RunRulesSummary } from "@/components/RunRulesSummary";
import { SummaryStats } from "@/components/SummaryStats";
import { SynthesisPanel } from "@/components/SynthesisPanel";
import type { AnalysisRun, MeasuredFact, TriageStatus } from "@/engine/schemas";

interface RunOverviewPageProps {
  isDrawerOpen: boolean;
  onCloseDrawer: () => void;
  onSaveTriage: (status: TriageStatus, note: string) => void;
  onSelectAnomaly: (anomalyId: string) => void;
  revealNonce: number;
  run: AnalysisRun;
  savingTriage: boolean;
  selectedAnomalyId: string | null;
}

const renderVerifiedFacts = (
  facts: readonly MeasuredFact[],
  onSelectAnomaly: (anomalyId: string) => void,
): ReactElement => {
  return (
    <Paper withBorder p="md" radius="md">
      <Stack gap="sm">
        <Title order={2} size="h4">
          Verified Facts
        </Title>
        {facts.length === 0 ? (
          <Text c="dimmed" size="sm">
            No verified facts were recorded.
          </Text>
        ) : (
          facts.map((fact) => {
            return (
              <Stack
                key={`${fact.statement}::${fact.anomaly_ids.join(",")}`}
                gap={6}
              >
                <Text size="sm">{fact.statement}</Text>
                {fact.anomaly_ids.length === 0 ? null : (
                  <Group gap={6}>
                    {fact.anomaly_ids.map((anomalyId) => {
                      return (
                        <Badge
                          key={anomalyId}
                          color="blue"
                          component="button"
                          style={{ cursor: "pointer" }}
                          type="button"
                          variant="light"
                          onClick={() => {
                            onSelectAnomaly(anomalyId);
                          }}
                        >
                          {anomalyId}
                        </Badge>
                      );
                    })}
                  </Group>
                )}
              </Stack>
            );
          })
        )}
      </Stack>
    </Paper>
  );
};

export const RunOverviewPage = ({
  isDrawerOpen,
  onCloseDrawer,
  onSaveTriage,
  onSelectAnomaly,
  revealNonce,
  run,
  savingTriage,
  selectedAnomalyId,
}: RunOverviewPageProps): ReactElement => {
  const { anomalies, dataQuality, id, synthesis, thresholds, triage } = run;
  const measuredFacts = synthesis.content.measured_facts;
  const selectedMeasuredFacts =
    selectedAnomalyId === null
      ? []
      : measuredFacts.filter((fact) =>
          fact.anomaly_ids.includes(selectedAnomalyId),
        );

  return (
    <>
      <SummaryStats loading={false} run={run} />
      <RunRulesSummary thresholds={thresholds} />
      <AnomalyCharts run={run} />
      <DataQualityPanel dataQuality={dataQuality} />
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
      <Paper withBorder p="sm" radius="md">
        <Stack gap="sm">
          <Title order={2} size="h4">
            Anomalies
          </Title>
          <AppErrorBoundary>
            <AnomaliesTable
              key={`${id}:${String(revealNonce)}`}
              anomalies={anomalies}
              loading={false}
              revealNonce={revealNonce}
              selectedAnomalyId={selectedAnomalyId}
              triage={triage}
              onSelectAnomaly={onSelectAnomaly}
            />
          </AppErrorBoundary>
        </Stack>
      </Paper>
      <EvidenceDrawer
        key={selectedAnomalyId ?? "none"}
        measuredFacts={selectedMeasuredFacts}
        opened={isDrawerOpen}
        saving={savingTriage}
        anomaly={
          anomalies.find((item) => item.id === selectedAnomalyId) ?? null
        }
        triage={
          selectedAnomalyId === null
            ? null
            : (triage[selectedAnomalyId] ?? null)
        }
        onClose={onCloseDrawer}
        onSave={onSaveTriage}
      />
    </>
  );
};
