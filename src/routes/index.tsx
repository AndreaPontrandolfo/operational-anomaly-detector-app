import {
  type ReactElement,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Alert,
  Button,
  Center,
  Loader,
  Paper,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { createFileRoute } from "@tanstack/react-router";
import { AnomaliesTable } from "@/components/AnomaliesTable";
import { AnomalyCharts } from "@/components/AnomalyCharts";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { AppLayout } from "@/components/AppLayout";
import { DataQualityPanel } from "@/components/DataQualityPanel";
import { EvidenceDrawer } from "@/components/EvidenceDrawer";
import { NewAnalysisPanel } from "@/components/NewAnalysisPanel";
import { RunSidebar } from "@/components/RunSidebar";
import { SummaryStats } from "@/components/SummaryStats";
import { SynthesisPanel } from "@/components/SynthesisPanel";
import { ThresholdsPanel } from "@/components/ThresholdsPanel";
import { computeFalsePositiveRate } from "@/engine/computeFalsePositiveRate";
import {
  type AnalysisRun,
  DEFAULT_THRESHOLDS,
  type HallucinationSimulationResult,
  type RuleThresholds,
  type RunSummary,
  type SynthesisAudit,
  type TriageStatus,
} from "@/engine/schemas";
import { analyzeCsvFn } from "@/server/functions/analyzeCsvFn";
import { analyzeSampleFn } from "@/server/functions/analyzeSampleFn";
import { deleteRunFn } from "@/server/functions/deleteRunFn";
import { getAppBootstrapFn } from "@/server/functions/getAppBootstrapFn";
import { getRunFn } from "@/server/functions/getRunFn";
import { regenerateSynthesisFn } from "@/server/functions/regenerateSynthesisFn";
import { rerunThresholdsFn } from "@/server/functions/rerunThresholdsFn";
import { simulateHallucinationFn } from "@/server/functions/simulateHallucinationFn";
import { updateTriageFn } from "@/server/functions/updateTriageFn";

type SampleId = "clean_baseline" | "corrupted_feed" | "incident_burst";
type WorkspaceView = "new" | "overview" | "thresholds";

interface SampleChoice {
  description: string;
  id: SampleId;
  label: string;
}

type PendingAction =
  | "bootstrap"
  | "delete"
  | "idle"
  | "open-run"
  | "regenerate"
  | "rerun"
  | "sample"
  | "simulate"
  | "triage"
  | "upload";

const sampleSubtitles = {
  clean_baseline: "Normal traffic, zero anomalies under default rules",
  corrupted_feed: "Malformed rows quarantined alongside real anomalies",
  incident_burst: "Triggers all four deterministic detection rules",
} as const satisfies Record<SampleId, string>;

const defaultSamples: readonly SampleChoice[] = [
  {
    description: sampleSubtitles.clean_baseline,
    id: "clean_baseline",
    label: "Clean Baseline",
  },
  {
    description: sampleSubtitles.incident_burst,
    id: "incident_burst",
    label: "Incident Burst",
  },
  {
    description: sampleSubtitles.corrupted_feed,
    id: "corrupted_feed",
    label: "Corrupted Feed",
  },
];

const sampleIdList: readonly string[] = [
  "clean_baseline",
  "corrupted_feed",
  "incident_burst",
];

const isSampleId = (value: string): value is SampleId =>
  sampleIdList.includes(value);

const readMessage = (error: unknown): string | null => {
  if (typeof error === "string" && error.trim().length > 0) {
    return error.trim();
  }

  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.trim();
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string" &&
    error.message.trim().length > 0
  ) {
    return error.message.trim();
  }

  return null;
};

const readMissingHeaders = (error: unknown): string[] => {
  if (
    typeof error !== "object" ||
    error === null ||
    !("missingHeaders" in error)
  ) {
    return [];
  }

  if (!Array.isArray(error.missingHeaders)) {
    return [];
  }

  return error.missingHeaders.filter(
    (header): header is string =>
      typeof header === "string" && header.trim().length > 0,
  );
};

const formatActionError = (error: unknown): string => {
  const missingHeaders = readMissingHeaders(error);
  const message = readMessage(error);

  if (missingHeaders.length > 0) {
    const listed = missingHeaders.join(", ");

    if (message?.includes(listed)) {
      return message;
    }

    return `CSV is missing required headers: ${listed}.`;
  }

  return message ?? "The request failed. Try again.";
};

const toSummary = (run: AnalysisRun): RunSummary => {
  return {
    aiMode: run.synthesis.audit.mode,
    anomalyCount: run.anomalies.length,
    createdAt: run.createdAt,
    falsePositiveRate: computeFalsePositiveRate(run.triage, run.anomalies),
    id: run.id,
    name: run.name,
    quarantinedCount: run.dataQuality.quarantinedCount,
    source: run.source,
    totalRows: run.dataQuality.totalRows,
    updatedAt: run.updatedAt,
  };
};

const upsertSummary = (
  runs: readonly RunSummary[],
  summary: RunSummary,
): RunSummary[] => {
  return [...runs.filter((item) => item.id !== summary.id), summary].toSorted(
    (left, right) => right.updatedAt.localeCompare(left.updatedAt),
  );
};

interface SampleMetaLike {
  description: string;
  id: string;
  label: string;
}

const mapSamples = (samples: readonly SampleMetaLike[]): SampleChoice[] => {
  const mapped: SampleChoice[] = [];

  for (const sample of samples) {
    if (!isSampleId(sample.id)) {
      continue;
    }

    mapped.push({
      description: sampleSubtitles[sample.id],
      id: sample.id,
      label: sample.label,
    });
  }

  if (mapped.length === 0) {
    return [...defaultSamples];
  }

  return mapped;
};

const runRefreshActions: readonly PendingAction[] = [
  "open-run",
  "rerun",
  "sample",
  "upload",
];

const tableLoadingActions: readonly PendingAction[] = ["open-run", "rerun"];

const IndexPage = (): ReactElement => {
  const [isNavbarOpen, { close: closeNavbar, toggle: toggleNavbar }] =
    useDisclosure(false);
  const [activeView, setActiveView] = useState<WorkspaceView>("new");
  const [pending, setPending] = useState<PendingAction>("bootstrap");
  const [error, setError] = useState<string | null>(null);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [samples, setSamples] =
    useState<readonly SampleChoice[]>(defaultSamples);
  const [activeRun, setActiveRun] = useState<AnalysisRun | null>(null);
  const [thresholds, setThresholds] =
    useState<RuleThresholds>(DEFAULT_THRESHOLDS);
  const [configuredAiMode, setConfiguredAiMode] = useState<
    SynthesisAudit["mode"] | null
  >(null);
  const [simulation, setSimulation] =
    useState<HallucinationSimulationResult | null>(null);
  const [selectedAnomalyId, setSelectedAnomalyId] = useState<string | null>(
    null,
  );
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [revealNonce, setRevealNonce] = useState(0);
  const [pendingSampleId, setPendingSampleId] = useState<SampleId | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const generation = useRef(0);
  const activeRunRef = useRef<AnalysisRun | null>(null);
  const selectedIdRef = useRef<string | null>(null);

  const commitRun = useCallback((run: AnalysisRun): void => {
    const previousId = activeRunRef.current?.id ?? null;
    const selectedId = selectedIdRef.current;

    activeRunRef.current = run;
    setActiveRun(run);
    setThresholds(run.thresholds);
    setRuns((current) => upsertSummary(current, toSummary(run)));

    if (previousId !== run.id) {
      selectedIdRef.current = null;
      setSimulation(null);
      setSelectedAnomalyId(null);
      setIsDrawerOpen(false);
      setRevealNonce(0);

      return;
    }

    if (
      selectedId !== null &&
      !run.anomalies.some((item) => item.id === selectedId)
    ) {
      selectedIdRef.current = null;
      setSelectedAnomalyId(null);
      setIsDrawerOpen(false);
    }
  }, []);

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

        setError(formatActionError(error_));
      } finally {
        if (token === generation.current) {
          setPending("idle");
          setPendingSampleId(null);
          setPendingDeleteId(null);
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

  useEffect(() => {
    start("bootstrap", async (token) => {
      const bootstrap = await getAppBootstrapFn();

      if (token !== generation.current) {
        return;
      }

      setConfiguredAiMode(bootstrap.aiConfig.mode);
      setSamples(mapSamples(bootstrap.samples));
      setRuns(bootstrap.runs);

      if (bootstrap.activeRun === null) {
        activeRunRef.current = null;
        setActiveRun(null);
        setActiveView("new");

        return;
      }

      commitRun(bootstrap.activeRun);
      setActiveView("overview");
    });
  }, [commitRun, start]);

  const requireActiveRun = (): AnalysisRun | null => {
    const run = activeRunRef.current;

    if (run === null) {
      setError("Load a run before continuing.");
    }

    return run;
  };

  const handleLoadSample = (sampleId: SampleId): void => {
    setPendingSampleId(sampleId);
    start("sample", async (token) => {
      const run = await analyzeSampleFn({ data: { sampleId } });

      if (token !== generation.current) {
        return;
      }

      commitRun(run);
      setActiveView("overview");
      closeNavbar();
    });
  };

  const handleUploadCsv = (fileName: string, csvText: string): void => {
    start("upload", async (token) => {
      const run = await analyzeCsvFn({ data: { csvText, fileName } });

      if (token !== generation.current) {
        return;
      }

      commitRun(run);
      setActiveView("overview");
      closeNavbar();
    });
  };

  const handleSelectRun = (runId: string): void => {
    if (runId === activeRunRef.current?.id) {
      setActiveView("overview");
      closeNavbar();

      return;
    }

    start("open-run", async (token) => {
      const run = await getRunFn({ data: { runId } });

      if (token !== generation.current) {
        return;
      }

      if (run === null) {
        setError("That saved run could not be opened.");

        return;
      }

      commitRun(run);
      setActiveView("overview");
      closeNavbar();
    });
  };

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

      const isActiveRun = activeRunRef.current?.id === runId;
      const remaining = runs.filter((item) => item.id !== runId);

      setRuns(remaining);

      if (!isActiveRun) {
        return;
      }

      activeRunRef.current = null;
      setActiveRun(null);
      setSimulation(null);
      selectedIdRef.current = null;
      setSelectedAnomalyId(null);
      setIsDrawerOpen(false);

      const nextRun = remaining[0];

      if (nextRun === undefined) {
        setActiveView("new");

        return;
      }

      const opened = await getRunFn({ data: { runId: nextRun.id } });

      if (token !== generation.current) {
        return;
      }

      if (opened === null) {
        setError("The next saved run could not be opened.");
        setActiveView("new");

        return;
      }

      commitRun(opened);
    });
  };

  const handleRerunThresholds = (): void => {
    const run = requireActiveRun();

    if (run === null) {
      return;
    }

    setSimulation(null);
    start("rerun", async (token) => {
      const updated = await rerunThresholdsFn({
        data: { runId: run.id, thresholds },
      });

      if (token !== generation.current) {
        return;
      }

      commitRun(updated);
      setActiveView("overview");
    });
  };

  const effectiveAiMode = activeRun?.synthesis.audit.mode ?? configuredAiMode;

  return (
    <AppLayout
      configuredAiMode={configuredAiMode}
      navbarOpened={isNavbarOpen}
      run={activeRun}
      navbar={
        <RunSidebar
          activeRunAnomalyCount={activeRun?.anomalies.length ?? null}
          activeRunId={activeRun?.id ?? null}
          activeView={activeView}
          aiMode={effectiveAiMode}
          busy={pending !== "idle"}
          pendingDeleteId={pendingDeleteId}
          runs={runs}
          onDeleteRun={handleDeleteRun}
          onSelectRun={handleSelectRun}
          onSelectView={(view) => {
            setActiveView(view);
            closeNavbar();
          }}
        />
      }
      onNavbarToggle={toggleNavbar}
    >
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

        {pending === "bootstrap" ? (
          <Center mih={240}>
            <Loader />
          </Center>
        ) : null}

        {pending !== "bootstrap" && activeView === "new" ? (
          <NewAnalysisPanel
            busy={pending !== "idle"}
            pendingSampleId={pendingSampleId}
            samples={samples}
            uploadLoading={pending === "upload"}
            onLoadSample={handleLoadSample}
            onUploadCsv={handleUploadCsv}
            onRejectUpload={(message) => {
              setError(message);
            }}
          />
        ) : null}

        {pending !== "bootstrap" && activeView === "thresholds" ? (
          <ThresholdsPanel
            activeRunName={activeRun?.name ?? null}
            busy={pending !== "idle"}
            rerunLoading={pending === "rerun"}
            savedThresholds={activeRun?.thresholds ?? null}
            thresholds={thresholds}
            onRerun={handleRerunThresholds}
            onThresholdsChange={setThresholds}
            onResetDefaults={() => {
              setThresholds(DEFAULT_THRESHOLDS);
            }}
          />
        ) : null}

        {pending !== "bootstrap" &&
        activeView === "overview" &&
        activeRun === null ? (
          <Paper withBorder p="xl" radius="md">
            <Stack align="flex-start" gap="sm">
              <Title order={2} size="h3">
                No analysis selected
              </Title>
              <Text c="dimmed" size="sm">
                Start a new analysis or pick a saved run from Recent Runs in the
                sidebar.
              </Text>
              <Button
                variant="light"
                onClick={() => {
                  setActiveView("new");
                }}
              >
                New Analysis
              </Button>
            </Stack>
          </Paper>
        ) : null}

        {pending !== "bootstrap" &&
        activeView === "overview" &&
        activeRun !== null ? (
          <>
            <SummaryStats
              run={activeRun}
              loading={runRefreshActions.includes(pending)}
            />
            <AnomalyCharts run={activeRun} />
            <DataQualityPanel dataQuality={activeRun.dataQuality} />
            <AppErrorBoundary>
              <SynthesisPanel
                regenerating={pending === "regenerate"}
                simulation={simulation}
                simulating={pending === "simulate"}
                stale={activeRun.synthesis.stale}
                synthesisAudit={activeRun.synthesis.audit}
                synthesisContent={activeRun.synthesis.content}
                onDismissSimulation={() => {
                  setSimulation(null);
                }}
                onRegenerate={() => {
                  const run = requireActiveRun();

                  if (run === null) {
                    return;
                  }

                  setSimulation(null);
                  start("regenerate", async (token) => {
                    const updated = await regenerateSynthesisFn({
                      data: { runId: run.id },
                    });

                    if (token !== generation.current) {
                      return;
                    }

                    commitRun(updated);
                  });
                }}
                onSelectAnomaly={(anomalyId) => {
                  const run = activeRunRef.current;

                  if (!run?.anomalies.some((item) => item.id === anomalyId)) {
                    setError(`Anomaly ${anomalyId} is not in this run.`);

                    return;
                  }

                  setError(null);
                  selectedIdRef.current = anomalyId;
                  setSelectedAnomalyId(anomalyId);
                  setIsDrawerOpen(true);
                  setRevealNonce((current) => current + 1);
                }}
                onSimulate={() => {
                  const run = requireActiveRun();

                  if (run === null) {
                    return;
                  }

                  start("simulate", async (token) => {
                    const result = await simulateHallucinationFn({
                      data: { runId: run.id },
                    });

                    if (token !== generation.current) {
                      return;
                    }

                    setSimulation(result);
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
                  key={`${activeRun.id}:${String(revealNonce)}`}
                  anomalies={activeRun.anomalies}
                  loading={tableLoadingActions.includes(pending)}
                  revealNonce={revealNonce}
                  selectedAnomalyId={selectedAnomalyId}
                  triage={activeRun.triage}
                  onSelectAnomaly={(anomalyId) => {
                    selectedIdRef.current = anomalyId;
                    setSelectedAnomalyId(anomalyId);
                    setIsDrawerOpen(true);
                  }}
                />
              </AppErrorBoundary>
            </Stack>
            <EvidenceDrawer
              key={selectedAnomalyId ?? "none"}
              opened={isDrawerOpen}
              saving={pending === "triage"}
              anomaly={
                activeRun.anomalies.find(
                  (item) => item.id === selectedAnomalyId,
                ) ?? null
              }
              triage={
                selectedAnomalyId === null
                  ? null
                  : (activeRun.triage[selectedAnomalyId] ?? null)
              }
              onClose={() => {
                setIsDrawerOpen(false);
              }}
              onSave={(status: TriageStatus, note) => {
                const run = requireActiveRun();

                if (run === null || selectedAnomalyId === null) {
                  return;
                }

                const anomalyId = selectedAnomalyId;

                start("triage", async (token) => {
                  const updated = await updateTriageFn({
                    data: {
                      anomalyId,
                      note,
                      runId: run.id,
                      status,
                    },
                  });

                  if (token !== generation.current) {
                    return;
                  }

                  commitRun(updated);
                });
              }}
            />
          </>
        ) : null}
      </Stack>
    </AppLayout>
  );
};

export const Route = createFileRoute("/")({
  component: IndexPage,
});
