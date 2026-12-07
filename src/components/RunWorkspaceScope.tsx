import { type ReactElement, useCallback, useRef, useState } from "react";
import { Alert, Stack } from "@mantine/core";
import { Outlet, useNavigate, useParams } from "@tanstack/react-router";
import { RunPageTabs } from "@/components/RunPageTabs";
import { WorkspaceLayout } from "@/components/WorkspaceLayout";
import {
  type AnalysisRun,
  DEFAULT_THRESHOLDS,
  type HallucinationSimulationResult,
  type RuleThresholds,
  type TriageStatus,
} from "@/engine/schemas";
import { rerunThresholdsFn } from "@/server/functions/rerunThresholdsFn";
import { updateTriageFn } from "@/server/functions/updateTriageFn";
import { formatWorkspaceActionError } from "@/utils/formatWorkspaceActionError";
import { runWorkspaceContext } from "@/workspace/runWorkspaceContext";

type PendingAction = "idle" | "regenerate" | "rerun" | "simulate" | "triage";

interface RunWorkspaceScopeProps {
  initialRun: AnalysisRun;
}

export const RunWorkspaceScope = ({
  initialRun,
}: RunWorkspaceScopeProps): ReactElement => {
  const { runId } = useParams({ strict: false });
  const navigate = useNavigate();
  const [run, setRun] = useState(initialRun);
  const [pending, setPending] = useState<PendingAction>("idle");
  const [error, setError] = useState<string | null>(null);
  const [thresholds, setThresholds] = useState<RuleThresholds>(
    initialRun.thresholds,
  );
  const [simulation, setSimulation] =
    useState<HallucinationSimulationResult | null>(null);
  const [selectedAnomalyId, setSelectedAnomalyId] = useState<string | null>(
    null,
  );
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [revealNonce, setRevealNonce] = useState(0);
  const generation = useRef(0);
  const activeRunRef = useRef(initialRun);
  const selectedIdRef = useRef<string | null>(null);

  const commitRun = useCallback((nextRun: AnalysisRun): void => {
    const previousId = activeRunRef.current.id;
    const selectedId = selectedIdRef.current;

    activeRunRef.current = nextRun;
    setRun(nextRun);
    setThresholds(nextRun.thresholds);

    if (previousId !== nextRun.id) {
      selectedIdRef.current = null;
      setSimulation(null);
      setSelectedAnomalyId(null);
      setIsDrawerOpen(false);
      setRevealNonce(0);

      return;
    }

    if (
      selectedId !== null &&
      !nextRun.anomalies.some((item) => item.id === selectedId)
    ) {
      selectedIdRef.current = null;
      setSelectedAnomalyId(null);
      setIsDrawerOpen(false);
    }
  }, []);

  const commitRunIfToken = useCallback(
    (token: number, nextRun: AnalysisRun): void => {
      if (token !== generation.current) {
        return;
      }

      commitRun(nextRun);
    },
    [commitRun],
  );

  const runActionIfToken = useCallback(
    (token: number, action: () => void): void => {
      if (token !== generation.current) {
        return;
      }

      action();
    },
    [],
  );

  const guard = useCallback(
    async (
      action: PendingAction,
      work: (token: number) => Promise<void>,
    ): Promise<void> => {
      const token = generation.current + 1;

      generation.current = token;
      setPending(action);
      setError(null);

      try {
        await work(token);
      } catch (error_: unknown) {
        if (token !== generation.current) {
          return;
        }

        setError(formatWorkspaceActionError(error_));
      } finally {
        if (token === generation.current) {
          setPending("idle");
        }
      }
    },
    [],
  );

  const start = useCallback(
    (action: PendingAction, work: (token: number) => Promise<void>): void => {
      guard(action, work).catch(() => undefined);
    },
    [guard],
  );

  const requireActiveRun = useCallback(
    (): AnalysisRun => activeRunRef.current,
    [],
  );

  const onRerunThresholds = useCallback((): void => {
    const activeRun = requireActiveRun();

    setSimulation(null);
    start("rerun", async (token) => {
      const updated = await rerunThresholdsFn({
        data: { runId: activeRun.id, thresholds },
      });

      commitRunIfToken(token, updated);
      navigate({ to: `/runs/${activeRun.id}` }).catch(() => undefined);
    });
  }, [commitRunIfToken, navigate, requireActiveRun, start, thresholds]);

  const onResetThresholdDefaults = useCallback((): void => {
    setThresholds(DEFAULT_THRESHOLDS);
  }, []);

  const onSaveTriage = useCallback(
    (status: TriageStatus, note: string): void => {
      const activeRun = requireActiveRun();

      if (selectedAnomalyId === null) {
        return;
      }

      const anomalyId = selectedAnomalyId;

      start("triage", async (token) => {
        const updated = await updateTriageFn({
          data: {
            anomalyId,
            note,
            runId: activeRun.id,
            status,
          },
        });

        commitRunIfToken(token, updated);
      });
    },
    [commitRunIfToken, requireActiveRun, selectedAnomalyId, start],
  );

  const resolvedRunId = runId ?? run.id;

  return (
    <runWorkspaceContext.Provider
      value={{
        commitRun,
        commitRunIfToken,
        isDrawerOpen,
        onResetThresholdDefaults,
        onRerunThresholds,
        onSaveTriage,
        pending,
        requireActiveRun,
        revealNonce,
        run,
        runActionIfToken,
        selectedAnomalyId,
        setError,
        setIsDrawerOpen,
        setRevealNonce,
        setSelectedAnomalyId: (anomalyId) => {
          selectedIdRef.current = anomalyId;
          setSelectedAnomalyId(anomalyId);
        },
        setSimulation,
        setThresholds,
        simulation,
        start,
        thresholds,
      }}
    >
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
          <RunPageTabs runId={resolvedRunId} />
          <Outlet />
        </Stack>
      </WorkspaceLayout>
    </runWorkspaceContext.Provider>
  );
};
