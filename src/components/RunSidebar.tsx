import { type ReactElement, useState } from "react";
import {
  ActionIcon,
  Badge,
  Button,
  Collapse,
  Group,
  NumberInput,
  Stack,
  Text,
  UnstyledButton,
} from "@mantine/core";
import { Dropzone } from "@mantine/dropzone";
import {
  IconChevronDown,
  IconChevronUp,
  IconTrash,
  IconUpload,
} from "@tabler/icons-react";
import {
  CSV_LIMITS,
  type RuleThresholds,
  type RunSummary,
} from "@/engine/schemas";

interface SampleChoice {
  description: string;
  id: "clean_baseline" | "corrupted_feed" | "incident_burst";
  label: string;
}

interface RunSidebarProps {
  activeRunId: string | null;
  busy: boolean;
  onDeleteRun: (runId: string) => void;
  onLoadSample: (sampleId: SampleChoice["id"]) => void;
  onRejectUpload: (message: string) => void;
  onResetDefaults: () => void;
  onRerun: () => void;
  rerunLoading: boolean;
  onSelectRun: (runId: string) => void;
  onThresholdsChange: (thresholds: RuleThresholds) => void;
  onUploadCsv: (fileName: string, text: string) => void;
  pendingDeleteId: string | null;
  pendingSampleId: SampleChoice["id"] | null;
  runs: readonly RunSummary[];
  samples: readonly SampleChoice[];
  savedThresholds: RuleThresholds | null;
  thresholds: RuleThresholds;
  uploadLoading: boolean;
}

const thresholdFields = [
  {
    integer: true,
    key: "duplicateWindowSeconds",
    label: "Duplicate window (seconds)",
  },
  {
    integer: false,
    key: "abnormalHardCap",
    label: "Abnormal amount hard cap",
  },
  {
    integer: false,
    key: "madMultiplier",
    label: "MAD multiplier",
  },
  {
    integer: true,
    key: "minSampleSize",
    label: "Minimum sample size",
  },
  {
    integer: true,
    key: "eventWindowMinutes",
    label: "Event window (minutes)",
  },
  {
    integer: true,
    key: "maxEventsInWindow",
    label: "Max events in window",
  },
  {
    integer: true,
    key: "failureWindowMinutes",
    label: "Failure window (minutes)",
  },
  {
    integer: true,
    key: "minFailuresInWindow",
    label: "Min failures in window",
  },
] as const satisfies readonly {
  integer: boolean;
  key: keyof RuleThresholds;
  label: string;
}[];

const formatTimestamp = (iso: string): string => {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return iso;
  }

  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const thresholdsDiffer = (
  draft: RuleThresholds,
  saved: RuleThresholds | null,
): boolean => {
  if (saved === null) {
    return false;
  }

  return thresholdFields.some((field) => draft[field.key] !== saved[field.key]);
};

interface InlineInterface2 {
  code: string;
  message: string;
}
interface InlineInterface {
  errors: readonly InlineInterface2[];
}
const rejectionMessage = (rejections: readonly InlineInterface[]): string => {
  const error = rejections[0]?.errors[0];

  if (error === undefined) {
    return "That file was rejected. Upload a text/csv file up to 5 MB.";
  }

  if (error.code === "file-too-large") {
    return "CSV file exceeds 5 MB.";
  }

  if (error.code === "file-invalid-type") {
    return "Only text/csv files can be uploaded.";
  }

  return error.message;
};

const sectionLabel = (label: string): ReactElement => {
  return (
    <Text c="dimmed" fw={700} size="xs" tt="uppercase">
      {label}
    </Text>
  );
};

export const RunSidebar = ({
  activeRunId,
  busy,
  onDeleteRun,
  onLoadSample,
  onRejectUpload,
  onResetDefaults,
  onRerun,
  rerunLoading,
  onSelectRun,
  onThresholdsChange,
  onUploadCsv,
  pendingDeleteId,
  pendingSampleId,
  runs,
  samples,
  savedThresholds,
  thresholds,
  uploadLoading,
}: RunSidebarProps): ReactElement => {
  const [isThresholdsOpen, setIsThresholdsOpen] = useState(false);
  const isThresholdsLocked = savedThresholds === null || busy;

  return (
    <Stack gap="lg">
      <Stack gap="xs">
        {sectionLabel("Upload CSV")}
        <Dropzone
          disabled={busy}
          loading={uploadLoading}
          maxFiles={1}
          maxSize={CSV_LIMITS.maxBytes}
          multiple={false}
          accept={{
            "application/vnd.ms-excel": [".csv"],
            "text/csv": [".csv"],
            "text/plain": [".csv"],
          }}
          onDrop={(files) => {
            const file = files[0];

            if (file === undefined) {
              return;
            }

            file.text().then(
              (text) => {
                onUploadCsv(file.name, text);
              },
              () => {
                onRejectUpload("The CSV file could not be read.");
              },
            );
          }}
          onReject={(rejections) => {
            onRejectUpload(rejectionMessage(rejections));
          }}
        >
          <Stack
            align="center"
            gap={4}
            py="sm"
            style={{ pointerEvents: "none" }}
          >
            <Dropzone.Idle>
              <IconUpload size={20} />
            </Dropzone.Idle>
            <Text size="sm" ta="center">
              Drop a CSV here or click to browse
            </Text>
            <Text c="dimmed" size="xs" ta="center">
              text/csv, max 5 MB
            </Text>
          </Stack>
        </Dropzone>
      </Stack>

      <Stack gap="xs">
        {sectionLabel("Sample Datasets")}
        {samples.map((sample) => {
          return (
            <Button
              fullWidth
              key={sample.id}
              disabled={busy && pendingSampleId !== sample.id}
              h="auto"
              justify="flex-start"
              loading={pendingSampleId === sample.id}
              py="xs"
              variant="light"
              onClick={() => {
                onLoadSample(sample.id);
              }}
            >
              <Stack align="flex-start" gap={0}>
                <Text fw={600} size="sm">
                  {sample.label}
                </Text>
                <Text c="dimmed" fw={400} size="xs">
                  {sample.description}
                </Text>
              </Stack>
            </Button>
          );
        })}
      </Stack>

      <Stack gap="xs">
        {sectionLabel("Analysis History")}
        {runs.length === 0 ? (
          <Text c="dimmed" size="sm">
            No saved runs yet.
          </Text>
        ) : (
          runs.map((run) => {
            const isActive = run.id === activeRunId;

            return (
              <Group key={run.id} gap="xs" wrap="nowrap">
                <UnstyledButton
                  aria-current={isActive ? "page" : undefined}
                  style={{ flex: 1, minWidth: 0 }}
                  onClick={() => {
                    onSelectRun(run.id);
                  }}
                >
                  <Stack
                    bg={isActive ? "blue.0" : "transparent"}
                    gap={2}
                    p="xs"
                    style={{ borderRadius: "var(--mantine-radius-sm)" }}
                  >
                    <Group justify="space-between" wrap="nowrap">
                      <Text fw={isActive ? 700 : 500} lineClamp={1} size="sm">
                        {run.name}
                      </Text>
                      <Badge
                        color={run.anomalyCount > 0 ? "red" : "green"}
                        variant="light"
                      >
                        {run.anomalyCount}
                      </Badge>
                    </Group>
                    <Text c="dimmed" size="xs">
                      {formatTimestamp(run.createdAt)}
                    </Text>
                  </Stack>
                </UnstyledButton>
                <ActionIcon
                  aria-label={`Delete ${run.name}`}
                  color="red"
                  disabled={busy && pendingDeleteId !== run.id}
                  loading={pendingDeleteId === run.id}
                  variant="subtle"
                  onClick={() => {
                    onDeleteRun(run.id);
                  }}
                >
                  <IconTrash size={16} />
                </ActionIcon>
              </Group>
            );
          })
        )}
      </Stack>

      <Stack gap="xs">
        <Button
          justify="space-between"
          variant="subtle"
          rightSection={
            isThresholdsOpen ? (
              <IconChevronUp size={16} />
            ) : (
              <IconChevronDown size={16} />
            )
          }
          onClick={() => {
            setIsThresholdsOpen((isOpen) => !isOpen);
          }}
        >
          Rule Thresholds
        </Button>
        <Collapse expanded={isThresholdsOpen}>
          <Stack gap="sm">
            {savedThresholds === null ? (
              <Text c="dimmed" size="sm">
                Load a run to edit thresholds.
              </Text>
            ) : null}
            {thresholdFields.map((field) => {
              return (
                <NumberInput
                  key={field.key}
                  allowDecimal={!field.integer}
                  allowNegative={false}
                  clampBehavior="blur"
                  decimalScale={field.integer ? 0 : 2}
                  disabled={isThresholdsLocked}
                  label={field.label}
                  min={0}
                  step={field.key === "madMultiplier" ? 0.1 : 1}
                  value={thresholds[field.key]}
                  onChange={(value) => {
                    if (typeof value !== "number" || Number.isNaN(value)) {
                      return;
                    }

                    const nextValue = field.integer ? Math.trunc(value) : value;

                    onThresholdsChange({
                      ...thresholds,
                      [field.key]: nextValue,
                    });
                  }}
                />
              );
            })}
            {thresholdsDiffer(thresholds, savedThresholds) ? (
              <Text c="dimmed" size="xs">
                Click Re-run Rules to apply these thresholds.
              </Text>
            ) : null}
            <Group grow>
              <Button
                disabled={savedThresholds === null || (busy && !rerunLoading)}
                loading={rerunLoading}
                variant="filled"
                onClick={onRerun}
              >
                Re-run Rules
              </Button>
              <Button
                disabled={isThresholdsLocked}
                variant="default"
                onClick={onResetDefaults}
              >
                Reset Defaults
              </Button>
            </Group>
          </Stack>
        </Collapse>
      </Stack>
    </Stack>
  );
};
