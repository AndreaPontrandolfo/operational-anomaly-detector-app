import { type ReactElement, useContext } from "react";
import { Stack, Title } from "@mantine/core";
import { AnomaliesTable } from "@/components/AnomaliesTable";
import { AnomalyCharts } from "@/components/AnomalyCharts";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { DataQualityPanel } from "@/components/DataQualityPanel";
import { EvidenceDrawer } from "@/components/EvidenceDrawer";
import { SummaryStats } from "@/components/SummaryStats";
import { SynthesisPanel } from "@/components/SynthesisPanel";
import { regenerateSynthesisFn } from "@/server/functions/regenerateSynthesisFn";
import { simulateHallucinationFn } from "@/server/functions/simulateHallucinationFn";
import { runWorkspaceContext } from "@/workspace/runWorkspaceContext";

const runRefreshActions = new Set(["rerun"]);

export const RunOverviewPage = (): ReactElement => {
  const workspace = useContext(runWorkspaceContext);

  if (workspace === null) {
    throw new Error("RunOverviewPage must render inside RunWorkspaceScope.");
  }

  const {
    commitRunIfToken,
    isDrawerOpen,
    pending,
    requireActiveRun,
    revealNonce,
    run,
    runActionIfToken,
    selectedAnomalyId,
    setError,
    setIsDrawerOpen,
    setRevealNonce,
    setSelectedAnomalyId,
    onSaveTriage,
    setSimulation,
    simulation,
    start,
  } = workspace;

  const { anomalies, dataQuality, id, synthesis, triage } = run;

  return (
    <>
      <SummaryStats run={run} loading={runRefreshActions.has(pending)} />
      <AnomalyCharts run={run} />
      <DataQualityPanel dataQuality={dataQuality} />
      <AppErrorBoundary>
        <SynthesisPanel
          regenerating={pending === "regenerate"}
          simulation={simulation}
          simulating={pending === "simulate"}
          stale={synthesis.stale}
          synthesisAudit={synthesis.audit}
          synthesisContent={synthesis.content}
          onDismissSimulation={() => {
            setSimulation(null);
          }}
          onRegenerate={() => {
            const activeRun = requireActiveRun();

            setSimulation(null);
            start("regenerate", async (token) => {
              const updated = await regenerateSynthesisFn({
                data: { runId: activeRun.id },
              });

              commitRunIfToken(token, updated);
            });
          }}
          onSelectAnomaly={(anomalyId) => {
            if (!anomalies.some((item) => item.id === anomalyId)) {
              setError(`Anomaly ${anomalyId} is not in this run.`);

              return;
            }

            setError(null);
            setSelectedAnomalyId(anomalyId);
            setIsDrawerOpen(true);
            setRevealNonce((current) => current + 1);
          }}
          onSimulate={() => {
            const activeRun = requireActiveRun();

            start("simulate", async (token) => {
              const result = await simulateHallucinationFn({
                data: { runId: activeRun.id },
              });

              runActionIfToken(token, () => {
                setSimulation(result);
              });
            });
          }}
        />
      </AppErrorBoundary>
      <Stack gap="sm">
        <Title order={2} size="h4">
          Anomalies
        </Title>
        <AppErrorBoundary>
          <AnomaliesTable
            key={`${id}:${String(revealNonce)}`}
            anomalies={anomalies}
            loading={pending === "rerun"}
            revealNonce={revealNonce}
            selectedAnomalyId={selectedAnomalyId}
            triage={triage}
            onSelectAnomaly={(anomalyId) => {
              setSelectedAnomalyId(anomalyId);
              setIsDrawerOpen(true);
            }}
          />
        </AppErrorBoundary>
      </Stack>
      <EvidenceDrawer
        key={selectedAnomalyId ?? "none"}
        saving={pending === "triage"}
        opened={isDrawerOpen}
        anomaly={
          anomalies.find((item) => item.id === selectedAnomalyId) ?? null
        }
        triage={
          selectedAnomalyId === null
            ? null
            : (triage[selectedAnomalyId] ?? null)
        }
        onSave={onSaveTriage}
        onClose={() => {
          setIsDrawerOpen(false);
        }}
      />
    </>
  );
};
