import { DataTable } from "mantine-datatable";
import { type ReactElement, useEffect, useState } from "react";
import {
  Affix,
  Alert,
  Badge,
  Button,
  DataList,
  Group,
  Notification,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import { WorkspaceLayout } from "@/components/WorkspaceLayout";
import type {
  AnalysisRun,
  Anomaly,
  EvidenceRow,
  RuleId,
  Severity,
  TriageStatus,
} from "@/engine/schemas";
import { updateTriageFn } from "@/server/functions/updateTriageFn";
import { formatWorkspaceActionError } from "@/utils/formatWorkspaceActionError";

interface AnomalyDetailPageProps {
  anomalyId: string;
  initialRun: AnalysisRun;
}

const ruleLabels = {
  ABNORMAL_TRANSACTION: "Abnormal amount",
  DUPLICATE_TRANSACTION: "Duplicate transaction",
  REPEATED_FAILURES: "Repeated failures",
  TOO_MANY_EVENTS: "Too many events",
} as const satisfies Record<RuleId, string>;

const severityColors = {
  high: "red",
  low: "yellow",
  medium: "orange",
} as const satisfies Record<Severity, string>;

const severityLabels = {
  high: "High",
  low: "Low",
  medium: "Medium",
} as const satisfies Record<Severity, string>;

const triageOptions = [
  { label: "Unreviewed", value: "unreviewed" },
  { label: "Confirmed", value: "confirmed" },
  { label: "False positive", value: "false_positive" },
  { label: "Under scrutiny", value: "under_scrutiny" },
] as const satisfies readonly { label: string; value: TriageStatus }[];

const isTriageStatus = (value: string): value is TriageStatus => {
  return triageOptions.some((option) => option.value === value);
};

const triageLabel = (value: TriageStatus): string => {
  return triageOptions.find((option) => option.value === value)?.label ?? value;
};

const formatTimestamp = (iso: string): string => {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return iso;
  }

  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  });
};

const formatTimeWindow = (anomaly: Anomaly): string => {
  if (anomaly.timestampStart === anomaly.timestampEnd) {
    return formatTimestamp(anomaly.timestampStart);
  }

  return `${formatTimestamp(anomaly.timestampStart)} → ${formatTimestamp(anomaly.timestampEnd)}`;
};

const formatQuantity = (value: number, unit: string): string => {
  return `${value.toLocaleString("en-US")} ${unit}`;
};

const optionalText = (value: string | undefined): string => {
  if (value === undefined || value.length === 0) {
    return "—";
  }

  return value;
};

const formatEventIds = (eventIds: readonly string[]): string => {
  const preview = eventIds.slice(0, 5).join(", ");

  if (eventIds.length <= 5) {
    return `${String(eventIds.length)} (${preview})`;
  }

  return `${String(eventIds.length)} (${preview}, +${String(eventIds.length - 5)} more)`;
};

const evidenceRowKey = (row: EvidenceRow): string => {
  return `${String(row.lineNumber)}-${row.eventId}`;
};

export const AnomalyDetailPage = ({
  anomalyId,
  initialRun,
}: AnomalyDetailPageProps): ReactElement => {
  const [run, setRun] = useState(initialRun);
  const anomaly = run.anomalies.find((item) => item.id === anomalyId);
  const triage = run.triage[anomalyId] ?? null;
  const savedStatus: TriageStatus = triage?.status ?? "unreviewed";
  const [status, setStatus] = useState<TriageStatus>(savedStatus);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  useEffect(() => {
    if (savedMessage === null) {
      return;
    }

    const timer = window.setTimeout(() => {
      setSavedMessage(null);
    }, 4000);

    return () => {
      window.clearTimeout(timer);
    };
  }, [savedMessage]);

  if (anomaly === undefined) {
    return (
      <WorkspaceLayout run={null}>
        <Alert color="red" title="Anomaly not found" variant="light">
          Anomaly {anomalyId} does not exist in this run.
        </Alert>
      </WorkspaceLayout>
    );
  }

  const measuredFacts = run.synthesis.content.measured_facts.filter((fact) =>
    fact.anomaly_ids.includes(anomaly.id),
  );
  const relatedHypotheses = run.synthesis.content.hypotheses.filter(
    (hypothesis) => hypothesis.related_anomaly_ids.includes(anomaly.id),
  );
  const hasUnsavedChange = status !== savedStatus;

  const handleSaveTriage = (): void => {
    const nextStatus = status;

    setIsSaving(true);
    setError(null);
    setSavedMessage(null);
    updateTriageFn({
      data: {
        anomalyId: anomaly.id,
        note: "",
        runId: run.id,
        status: nextStatus,
      },
    })
      .then((updated) => {
        setRun(updated);
        setSavedMessage(`Status updated to ${triageLabel(nextStatus)}.`);
      })
      .catch((saveError: unknown) => {
        setError(formatWorkspaceActionError(saveError));
      })
      .finally(() => {
        setIsSaving(false);
      });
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
        <Stack>
          <Stack gap={4}>
            <Title order={1} size="h3">
              {anomaly.title}
            </Title>
            <Text c="dimmed" size="sm">
              {anomaly.summary}
            </Text>
          </Stack>
          <Group gap="xs">
            <Badge size="md" variant="outline">
              {anomaly.id}
            </Badge>
            <Badge color="blue" size="md" variant="light">
              {ruleLabels[anomaly.rule]}
            </Badge>
            <Badge
              color={severityColors[anomaly.severity]}
              size="md"
              variant="light"
            >
              {severityLabels[anomaly.severity]}
            </Badge>
          </Group>
        </Stack>
        <SimpleGrid cols={{ base: 1, lg: 2 }}>
          <Paper withBorder p="md" radius="md">
            <Stack gap="sm">
              <Title order={2} size="h4">
                Overview
              </Title>
              <DataList orientation="vertical" size="md">
                <DataList.Item>
                  <DataList.ItemLabel>Account</DataList.ItemLabel>
                  <DataList.ItemValue>{anomaly.accountId}</DataList.ItemValue>
                </DataList.Item>
                <DataList.Item>
                  <DataList.ItemLabel>
                    Measured vs. Threshold
                  </DataList.ItemLabel>
                  <DataList.ItemValue>
                    {formatQuantity(anomaly.measuredValue, anomaly.unit)} vs{" "}
                    {formatQuantity(anomaly.thresholdValue, anomaly.unit)}
                  </DataList.ItemValue>
                </DataList.Item>
                <DataList.Item>
                  <DataList.ItemLabel>Time Window</DataList.ItemLabel>
                  <DataList.ItemValue>
                    {formatTimeWindow(anomaly)}
                  </DataList.ItemValue>
                </DataList.Item>
                <DataList.Item>
                  <DataList.ItemLabel>CSV Lines</DataList.ItemLabel>
                  <DataList.ItemValue>
                    {anomaly.rowNumbers.join(", ")}
                  </DataList.ItemValue>
                </DataList.Item>
                <DataList.Item>
                  <DataList.ItemLabel>Events</DataList.ItemLabel>
                  <DataList.ItemValue>
                    {formatEventIds(anomaly.eventIds)}
                  </DataList.ItemValue>
                </DataList.Item>
              </DataList>
            </Stack>
          </Paper>
          <Paper withBorder p="md" radius="md">
            <Stack gap="md">
              <Stack gap={4}>
                <Title order={2} size="h4">
                  Human Triage
                </Title>
                <Text c="dimmed" size="sm">
                  Classify whether this anomaly is confirmed, a false positive,
                  or under scrutiny.
                </Text>
              </Stack>
              <Select
                allowDeselect={false}
                data={[...triageOptions]}
                disabled={isSaving}
                label="Triage status"
                value={status}
                onChange={(value) => {
                  if (value !== null && isTriageStatus(value)) {
                    setStatus(value);
                  }
                }}
              />
              <Group align="center" justify="space-between">
                <Text c="dimmed" size="xs">
                  {triage === null
                    ? "Not triaged yet"
                    : `Last saved ${formatTimestamp(triage.updatedAt)}`}
                </Text>
                <Button
                  disabled={!hasUnsavedChange}
                  loading={isSaving}
                  onClick={handleSaveTriage}
                >
                  Save Triage
                </Button>
              </Group>
            </Stack>
          </Paper>
        </SimpleGrid>
        {measuredFacts.length === 0 && relatedHypotheses.length === 0 ? null : (
          <SimpleGrid cols={{ base: 1, lg: 2 }}>
            <Paper withBorder p="md" radius="md">
              <Stack gap="sm">
                <Title order={2} size="h4">
                  Verified Facts
                </Title>
                {measuredFacts.length === 0 ? (
                  <Text c="dimmed" size="sm">
                    No verified facts cite this anomaly.
                  </Text>
                ) : (
                  measuredFacts.map((fact) => {
                    return (
                      <Text key={fact.statement} size="sm">
                        {fact.statement}
                      </Text>
                    );
                  })
                )}
              </Stack>
            </Paper>
            <Paper withBorder p="md" radius="md">
              <Stack gap="sm">
                <Title order={2} size="h4">
                  AI Synthesis
                </Title>
                {relatedHypotheses.length === 0 ? (
                  <Text c="dimmed" size="sm">
                    No hypotheses cite this anomaly.
                  </Text>
                ) : (
                  relatedHypotheses.map((item) => {
                    return (
                      <Stack
                        key={`${item.hypothesis}::${item.suggested_check}`}
                        gap={4}
                      >
                        <Text size="sm">{item.hypothesis}</Text>
                        <Text size="sm">
                          <Text span fw={600}>
                            Suggested check:{" "}
                          </Text>
                          {item.suggested_check}
                        </Text>
                      </Stack>
                    );
                  })
                )}
              </Stack>
            </Paper>
          </SimpleGrid>
        )}
        <Paper withBorder p="sm" radius="md">
          <Stack gap="sm">
            <Title order={2} size="h4">
              Evidence Rows
            </Title>
            <DataTable
              highlightOnHover
              striped
              withTableBorder
              borderRadius="md"
              idAccessor={evidenceRowKey}
              minHeight={120}
              noRecordsText="No evidence rows were recorded for this anomaly."
              records={[...anomaly.evidenceRows]}
              columns={[
                { accessor: "lineNumber", title: "CSV Line", width: 100 },
                { accessor: "eventId", title: "Event" },
                { accessor: "accountId", title: "Account" },
                {
                  accessor: "timestamp",
                  render: (row) => formatTimestamp(row.timestamp),
                  title: "Timestamp",
                },
                {
                  accessor: "amount",
                  render: (row) =>
                    `${row.amount.toLocaleString("en-US")} ${row.currency}`,
                  textAlign: "right",
                  title: "Amount",
                },
                { accessor: "status", title: "Status" },
                {
                  accessor: "type",
                  render: (row) => optionalText(row.type),
                  title: "Type",
                },
                {
                  accessor: "country",
                  render: (row) => optionalText(row.country),
                  title: "Country",
                },
              ]}
            />
          </Stack>
        </Paper>
      </Stack>
      {savedMessage === null ? null : (
        <Affix position={{ bottom: 20, right: 20 }}>
          <Notification
            withBorder
            color="teal"
            icon={<IconCheck size={18} />}
            title="Triage updated"
            onClose={() => {
              setSavedMessage(null);
            }}
          >
            {savedMessage}
          </Notification>
        </Affix>
      )}
    </WorkspaceLayout>
  );
};
