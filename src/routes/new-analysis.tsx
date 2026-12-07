import {
  type ReactElement,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Alert, Center, Loader, Stack } from "@mantine/core";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { NewAnalysisPanel } from "@/components/NewAnalysisPanel";
import { WorkspaceLayout } from "@/components/WorkspaceLayout";
import { analyzeCsvFn } from "@/server/functions/analyzeCsvFn";
import { analyzeSampleFn } from "@/server/functions/analyzeSampleFn";
import { getAppBootstrapFn } from "@/server/functions/getAppBootstrapFn";
import { formatWorkspaceActionError } from "@/utils/formatWorkspaceActionError";

type SampleId = "clean_baseline" | "corrupted_feed" | "incident_burst";

interface SampleChoice {
  description: string;
  id: SampleId;
  label: string;
}

type PendingAction = "bootstrap" | "idle" | "sample" | "upload";

const sampleSubtitles = {
  clean_baseline: "Normal traffic, zero anomalies under workspace settings",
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

const NewAnalysisRoutePage = (): ReactElement => {
  const navigate = useNavigate();
  const [pending, setPending] = useState<PendingAction>("bootstrap");
  const [error, setError] = useState<string | null>(null);
  const [samples, setSamples] =
    useState<readonly SampleChoice[]>(defaultSamples);
  const [pendingSampleId, setPendingSampleId] = useState<SampleId | null>(null);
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
          setPendingSampleId(null);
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

      setSamples(mapSamples(bootstrap.samples));
    }).catch(() => undefined);
  }, [start]);

  const openRun = (runId: string): void => {
    navigate({ to: `/runs/${runId}` }).catch(() => undefined);
  };

  const handleLoadSample = (sampleId: SampleId): void => {
    setPendingSampleId(sampleId);
    start("sample", async (token) => {
      const run = await analyzeSampleFn({ data: { sampleId } });

      if (token !== generation.current) {
        return;
      }

      openRun(run.id);
    }).catch(() => undefined);
  };

  const handleUploadCsv = (fileName: string, csvText: string): void => {
    start("upload", async (token) => {
      const run = await analyzeCsvFn({ data: { csvText, fileName } });

      if (token !== generation.current) {
        return;
      }

      openRun(run.id);
    }).catch(() => undefined);
  };

  return (
    <WorkspaceLayout run={null}>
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
        ) : (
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
        )}
      </Stack>
    </WorkspaceLayout>
  );
};

export const Route = createFileRoute("/new-analysis")({
  component: NewAnalysisRoutePage,
});
