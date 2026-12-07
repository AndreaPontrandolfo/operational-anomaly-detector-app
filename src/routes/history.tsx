import {
  type ReactElement,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Alert, Center, Loader, Stack, Text, Title } from "@mantine/core";
import { createFileRoute } from "@tanstack/react-router";
import { HistoryRunsTable } from "@/components/HistoryRunsTable";
import { WorkspaceLayout } from "@/components/WorkspaceLayout";
import type { RunSummary } from "@/engine/schemas";
import { deleteRunFn } from "@/server/functions/deleteRunFn";
import { getAppBootstrapFn } from "@/server/functions/getAppBootstrapFn";
import { formatWorkspaceActionError } from "@/utils/formatWorkspaceActionError";

type PendingAction = "bootstrap" | "delete" | "idle";

const HistoryRoutePage = (): ReactElement => {
  const [pending, setPending] = useState<PendingAction>("bootstrap");
  const [error, setError] = useState<string | null>(null);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const generation = useRef(0);

  const start = useCallback(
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
          setPendingDeleteId(null);
        }
      }
    },
    [],
  );

  useEffect(() => {
    start("bootstrap", async (token) => {
      const bootstrap = await getAppBootstrapFn();

      if (token !== generation.current) {
        return;
      }

      setRuns(bootstrap.runs);
    }).catch(() => undefined);
  }, [start]);

  const handleDeleteRun = (runId: string): void => {
    setPendingDeleteId(runId);
    start("delete", async (token) => {
      const isDeleted = await deleteRunFn({ data: { runId } });

      if (token !== generation.current) {
        return;
      }

      if (!isDeleted) {
        setError(
          "That run could not be deleted. It may already have been removed.",
        );
      }

      setRuns((current) => current.filter((item) => item.id !== runId));
    }).catch(() => undefined);
  };

  return (
    <WorkspaceLayout run={null}>
      <Stack gap="lg">
        <Stack gap={4}>
          <Title order={1} size="h3">
            History
          </Title>
          <Text c="dimmed" size="sm">
            Saved analyses from uploads and samples. Open a run to review
            anomalies, synthesis, and triage.
          </Text>
        </Stack>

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

        {pending === "bootstrap" ? (
          <Center mih={240}>
            <Loader />
          </Center>
        ) : (
          <HistoryRunsTable
            busy={pending !== "idle"}
            pendingDeleteId={pendingDeleteId}
            runs={runs}
            onDeleteRun={handleDeleteRun}
            onError={setError}
          />
        )}
      </Stack>
    </WorkspaceLayout>
  );
};

export const Route = createFileRoute("/history")({
  component: HistoryRoutePage,
});
