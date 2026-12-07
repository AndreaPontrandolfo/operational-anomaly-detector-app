import type { ReactElement } from "react";
import { Paper, Stack, Title } from "@mantine/core";
import { AnomaliesTable } from "@/components/AnomaliesTable";
import { AnomalyCharts } from "@/components/AnomalyCharts";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { DataQualityPanel } from "@/components/DataQualityPanel";
import { EvidenceDrawer } from "@/components/EvidenceDrawer";
import { RunRulesSummary } from "@/components/RunRulesSummary";
import { SummaryStats } from "@/components/SummaryStats";
import { SynthesisPanel } from "@/components/SynthesisPanel";
import type { AnalysisRun, TriageStatus } from "@/engine/schemas";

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

  return (
    <>
      <SummaryStats loading={false} run={run} />
      <RunRulesSummary thresholds={thresholds} />
      <AnomalyCharts run={run} />
      <DataQualityPanel dataQuality={dataQuality} />
      <AppErrorBoundary>
        <SynthesisPanel
          synthesisAudit={synthesis.audit}
          synthesisContent={synthesis.content}
          onSelectAnomaly={onSelectAnomaly}
        />
      </AppErrorBoundary>
      <Paper withBorder p="sm">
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
