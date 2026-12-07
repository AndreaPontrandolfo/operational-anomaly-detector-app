import { type ReactElement, useState } from "react";
import { Alert, Stack } from "@mantine/core";
import { useNavigate } from "@tanstack/react-router";
import { RunOverviewPage } from "@/components/RunOverviewPage";
import { WorkspaceLayout } from "@/components/WorkspaceLayout";
import type { AnalysisRun } from "@/engine/schemas";

interface RunDetailProps {
  initialRun: AnalysisRun;
}

export const RunDetail = ({ initialRun }: RunDetailProps): ReactElement => {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  const handleSelectAnomaly = (anomalyId: string): void => {
    if (!initialRun.anomalies.some((item) => item.id === anomalyId)) {
      setError(`Anomaly ${anomalyId} is not in this run.`);

      return;
    }

    setError(null);
    navigate({
      params: { anomalyId, runId: initialRun.id },
      to: "/runs/$runId/anomalies/$anomalyId",
    }).catch((navigationError: unknown) => {
      setError(
        navigationError instanceof Error
          ? navigationError.message
          : "Failed to open anomaly details.",
      );
    });
  };

  return (
    <WorkspaceLayout run={initialRun}>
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
          run={initialRun}
          onSelectAnomaly={handleSelectAnomaly}
        />
      </Stack>
    </WorkspaceLayout>
  );
};
