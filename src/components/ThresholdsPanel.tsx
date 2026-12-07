import type { ReactElement } from "react";
import {
  Alert,
  Badge,
  Button,
  Group,
  NumberInput,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { IconInfoCircle, IconRefresh, IconRestore } from "@tabler/icons-react";
import type { RuleId, RuleThresholds } from "@/engine/schemas";

interface ThresholdsPanelProps {
  activeRunName: string | null;
  busy: boolean;
  onResetDefaults: () => void;
  onRerun: () => void;
  onThresholdsChange: (thresholds: RuleThresholds) => void;
  rerunLoading: boolean;
  savedThresholds: RuleThresholds | null;
  thresholds: RuleThresholds;
}

interface ThresholdFieldConfig {
  integer: boolean;
  key: keyof RuleThresholds;
  label: string;
}

interface RuleGroupConfig {
  description: string;
  fields: readonly ThresholdFieldConfig[];
  rule: RuleId;
}

const ruleGroups: readonly RuleGroupConfig[] = [
  {
    description:
      "Flags repeated event IDs and matching account/amount/currency events within a short window.",
    fields: [
      {
        integer: true,
        key: "duplicateWindowSeconds",
        label: "Near-duplicate window (seconds)",
      },
    ],
    rule: "DUPLICATE_TRANSACTION",
  },
  {
    description:
      "Flags amounts exceeding the hard cap or the per-currency median + k * MAD statistical bound.",
    fields: [
      {
        integer: false,
        key: "abnormalHardCap",
        label: "Amount hard cap",
      },
      {
        integer: false,
        key: "madMultiplier",
        label: "MAD multiplier (k)",
      },
      {
        integer: true,
        key: "minSampleSize",
        label: "Minimum per-currency sample size",
      },
    ],
    rule: "ABNORMAL_TRANSACTION",
  },
  {
    description:
      "Flags accounts producing too many transactions in a rolling time window.",
    fields: [
      {
        integer: true,
        key: "maxEventsInWindow",
        label: "Max events in window",
      },
      {
        integer: true,
        key: "eventWindowMinutes",
        label: "Rolling window (minutes)",
      },
    ],
    rule: "TOO_MANY_EVENTS",
  },
  {
    description:
      "Flags accounts hitting repeated failed transactions in a rolling time window.",
    fields: [
      {
        integer: true,
        key: "minFailuresInWindow",
        label: "Min failed events in window",
      },
      {
        integer: true,
        key: "failureWindowMinutes",
        label: "Rolling window (minutes)",
      },
    ],
    rule: "REPEATED_FAILURES",
  },
];

const allThresholdKeys: readonly (keyof RuleThresholds)[] = ruleGroups.flatMap(
  (group) => group.fields.map((field) => field.key),
);

const thresholdsDiffer = (
  draft: RuleThresholds,
  saved: RuleThresholds | null,
): boolean => {
  if (saved === null) {
    return false;
  }

  return allThresholdKeys.some((key) => draft[key] !== saved[key]);
};

export const ThresholdsPanel = ({
  activeRunName,
  busy,
  onResetDefaults,
  onRerun,
  onThresholdsChange,
  rerunLoading,
  savedThresholds,
  thresholds,
}: ThresholdsPanelProps): ReactElement => {
  const isLocked = savedThresholds === null || busy;
  const hasUnsavedChanges = thresholdsDiffer(thresholds, savedThresholds);

  return (
    <Stack gap="lg">
      <Group align="flex-start" justify="space-between" wrap="wrap">
        <Stack gap={4}>
          <Group gap="xs">
            <Title order={2} size="h3">
              Rule Thresholds
            </Title>
            {activeRunName === null ? null : (
              <Badge color="gray" variant="light">
                {activeRunName}
              </Badge>
            )}
          </Group>
          <Text c="dimmed" size="sm">
            Tune deterministic detection rules and re-run them against the
            stored CSV. Matching operator triage decisions are preserved by
            anomaly fingerprint.
          </Text>
        </Stack>
        <Group gap="xs">
          <Button
            disabled={isLocked}
            leftSection={<IconRestore size={16} />}
            variant="default"
            onClick={onResetDefaults}
          >
            Reset Defaults
          </Button>
          <Button
            disabled={savedThresholds === null || (busy && !rerunLoading)}
            leftSection={<IconRefresh size={16} />}
            loading={rerunLoading}
            onClick={onRerun}
          >
            Re-run Rules
          </Button>
        </Group>
      </Group>

      {savedThresholds === null ? (
        <Alert
          color="blue"
          icon={<IconInfoCircle size={18} />}
          title="No active run"
          variant="light"
        >
          Start a new analysis or select a saved run from Recent Runs to edit
          rule thresholds.
        </Alert>
      ) : null}

      {hasUnsavedChanges ? (
        <Alert
          color="yellow"
          icon={<IconInfoCircle size={18} />}
          variant="light"
        >
          You have unsaved threshold changes. Click Re-run Rules to recompute
          anomalies (existing AI synthesis will be marked stale until
          regenerated).
        </Alert>
      ) : null}

      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
        {ruleGroups.map((group) => {
          return (
            <Paper withBorder key={group.rule} p="md" radius="md">
              <Stack gap="sm">
                <Stack gap={2}>
                  <Text fw={700} size="sm">
                    {group.rule}
                  </Text>
                  <Text c="dimmed" size="xs">
                    {group.description}
                  </Text>
                </Stack>
                {group.fields.map((field) => {
                  return (
                    <NumberInput
                      key={field.key}
                      allowDecimal={!field.integer}
                      allowNegative={false}
                      clampBehavior="blur"
                      decimalScale={field.integer ? 0 : 2}
                      disabled={isLocked}
                      label={field.label}
                      min={0}
                      step={field.key === "madMultiplier" ? 0.1 : 1}
                      value={thresholds[field.key]}
                      onChange={(value) => {
                        if (typeof value !== "number" || Number.isNaN(value)) {
                          return;
                        }

                        const nextValue = field.integer
                          ? Math.trunc(value)
                          : value;

                        onThresholdsChange({
                          ...thresholds,
                          [field.key]: nextValue,
                        });
                      }}
                    />
                  );
                })}
              </Stack>
            </Paper>
          );
        })}
      </SimpleGrid>
    </Stack>
  );
};
