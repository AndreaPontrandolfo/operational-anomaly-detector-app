import { type ReactElement, useState } from "react";
import {
  Badge,
  Button,
  Drawer,
  Group,
  SegmentedControl,
  Stack,
  Table,
  Text,
  Textarea,
  Title,
} from "@mantine/core";
import type {
  Anomaly,
  MeasuredFact,
  RuleId,
  Severity,
  TriageEntry,
  TriageStatus,
} from "@/engine/schemas";

interface EvidenceDrawerProps {
  anomaly: Anomaly | null;
  measuredFacts: readonly MeasuredFact[];
  onClose: () => void;
  onSave: (status: TriageStatus, note: string) => void;
  opened: boolean;
  saving: boolean;
  triage: TriageEntry | null;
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

const formatQuantity = (value: number, unit: string): string => {
  return `${value.toLocaleString("en-US")} ${unit}`;
};

const optionalText = (value: string | undefined): string => {
  if (value === undefined || value.length === 0) {
    return "—";
  }

  return value;
};

export const EvidenceDrawer = ({
  anomaly,
  measuredFacts,
  onClose,
  onSave,
  opened,
  saving,
  triage,
}: EvidenceDrawerProps): ReactElement => {
  const savedStatus = triage?.status ?? "unreviewed";
  const savedNote = triage?.note ?? "";
  const [status, setStatus] = useState<TriageStatus>(savedStatus);
  const [note, setNote] = useState(savedNote);

  return (
    <Drawer
      opened={opened}
      padding="md"
      position="right"
      size="lg"
      title={anomaly?.title ?? "Evidence"}
      onClose={onClose}
    >
      {anomaly === null ? null : (
        <Stack gap="md">
          <Group gap="xs">
            <Badge variant="outline">{anomaly.id}</Badge>
            <Badge color="blue" variant="light">
              {ruleLabels[anomaly.rule]}
            </Badge>
            <Badge color={severityColors[anomaly.severity]} variant="light">
              {severityLabels[anomaly.severity]}
            </Badge>
          </Group>
          <Text size="sm">{anomaly.summary}</Text>
          <Text size="sm">
            {formatQuantity(anomaly.measuredValue, anomaly.unit)} vs{" "}
            {formatQuantity(anomaly.thresholdValue, anomaly.unit)}
          </Text>
          <Text c="dimmed" size="sm">
            {anomaly.timestampStart} → {anomaly.timestampEnd}
          </Text>
          <Text size="sm">CSV lines: {anomaly.rowNumbers.join(", ")}</Text>
          {measuredFacts.length === 0 ? null : (
            <Stack gap={4}>
              <Title order={3} size="h5">
                Verified facts
              </Title>
              {measuredFacts.map((fact) => {
                return (
                  <Text key={fact.statement} size="sm">
                    {fact.statement}
                  </Text>
                );
              })}
            </Stack>
          )}
          <Title order={3} size="h5">
            Evidence rows
          </Title>
          <Table highlightOnHover striped>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Line</Table.Th>
                <Table.Th>Event</Table.Th>
                <Table.Th>Account</Table.Th>
                <Table.Th>Time</Table.Th>
                <Table.Th>Amount</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th>Type</Table.Th>
                <Table.Th>Country</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {anomaly.evidenceRows.map((row) => {
                return (
                  <Table.Tr key={`${String(row.lineNumber)}-${row.eventId}`}>
                    <Table.Td>{row.lineNumber}</Table.Td>
                    <Table.Td>{row.eventId}</Table.Td>
                    <Table.Td>{row.accountId}</Table.Td>
                    <Table.Td>{row.timestamp}</Table.Td>
                    <Table.Td>
                      {row.amount.toLocaleString("en-US")} {row.currency}
                    </Table.Td>
                    <Table.Td>{row.status}</Table.Td>
                    <Table.Td>{optionalText(row.type)}</Table.Td>
                    <Table.Td>{optionalText(row.country)}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
          <Title order={3} size="h5">
            Human Triage
          </Title>
          <SegmentedControl
            fullWidth
            data={triageOptions}
            value={status}
            onChange={(value) => {
              if (isTriageStatus(value)) {
                setStatus(value);
              }
            }}
          />
          <Textarea
            autosize
            label="Note"
            minRows={3}
            placeholder="Optional operator note"
            value={note}
            onChange={(event) => {
              setNote(event.currentTarget.value);
            }}
          />
          {triage === null ? null : (
            <Text c="dimmed" size="xs">
              Last saved {formatTimestamp(triage.updatedAt)}
            </Text>
          )}
          <Button
            loading={saving}
            onClick={() => {
              onSave(status, note.trim());
            }}
          >
            Save Triage
          </Button>
        </Stack>
      )}
    </Drawer>
  );
};
