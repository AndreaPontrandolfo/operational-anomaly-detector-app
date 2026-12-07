import { type ReactElement, useState } from "react";
import { Alert, Stack } from "@mantine/core";
import { RunOverviewPage } from "@/components/RunOverviewPage";
import { WorkspaceLayout } from "@/components/WorkspaceLayout";
import type { AnalysisRun, TriageStatus } from "@/engine/schemas";
import { updateTriageFn } from "@/server/functions/updateTriageFn";
import { formatWorkspaceActionError } from "@/utils/formatWorkspaceActionError";

interface RunDetailProps {
  initialRun: AnalysisRun;
}

export const RunDetail = ({ initialRun }: RunDetailProps): ReactElement => {
  const [run, setRun] = useState(initialRun);
  const [isSavingTriage, setIsSavingTriage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedAnomalyId, setSelectedAnomalyId] = useState<string | null>(
    null,
  );
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [revealNonce, setRevealNonce] = useState(0);

  const handleSelectAnomaly = (anomalyId: string): void => {
    if (!run.anomalies.some((item) => item.id === anomalyId)) {
      setError(`Anomaly ${anomalyId} is not in this run.`);

      return;
    }

    setError(null);
    setSelectedAnomalyId(anomalyId);
    setIsDrawerOpen(true);
    setRevealNonce((current) => current + 1);
  };

  const handleSaveTriage = (status: TriageStatus, note: string): void => {
    if (selectedAnomalyId === null) {
      return;
    }

    const anomalyId = selectedAnomalyId;

    setIsSavingTriage(true);
    setError(null);
    updateTriageFn({
      data: {
        anomalyId,
        note,
        runId: run.id,
        status,
      },
    })
      .then((updated) => {
        setRun(updated);
      })
      .catch((saveError: unknown) => {
        setError(formatWorkspaceActionError(saveError));
      })
      .finally(() => {
        setIsSavingTriage(false);
      });
  };

  return (
    <WorkspaceLayout run={run}>
      <Stack gap="lg">
        {error === null ? null : (
          <Alert
            withCloseButton
            color="red"
            title="Action failed"
            variant="light"
            onClose={() => {
              setError(null);
            }}
          >
            {error}
          </Alert>
        )}
        <RunOverviewPage
          isDrawerOpen={isDrawerOpen}
          revealNonce={revealNonce}
          run={run}
          savingTriage={isSavingTriage}
          selectedAnomalyId={selectedAnomalyId}
          onSaveTriage={handleSaveTriage}
          onSelectAnomaly={handleSelectAnomaly}
          onCloseDrawer={() => {
            setIsDrawerOpen(false);
          }}
        />
      </Stack>
    </WorkspaceLayout>
  );
};
