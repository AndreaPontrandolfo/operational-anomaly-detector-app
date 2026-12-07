import type { ReactElement } from "react";
import {
  Badge,
  DataList,
  Group,
  Paper,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import type {
  SynthesisAudit,
  SynthesisContent,
  VerificationViolation,
} from "@/engine/schemas";

interface SynthesisPanelProps {
  onSelectAnomaly: (anomalyId: string) => void;
  synthesisAudit: SynthesisAudit;
  synthesisContent: SynthesisContent;
}

const verificationBadge = (
  mode: SynthesisAudit["mode"],
): { color: string; label: string } => {
  if (mode === "demo") {
    return { color: "blue", label: "Demo Mode" };
  }

  if (mode === "fallback") {
    return { color: "orange", label: "Fallback Triggered" };
  }

  return { color: "green", label: "Verified" };
};

const anomalyPills = (
  anomalyIds: readonly string[],
  onSelectAnomaly: (anomalyId: string) => void,
): ReactElement | null => {
  if (anomalyIds.length === 0) {
    return null;
  }

  return (
    <Group gap={6}>
      {anomalyIds.map((anomalyId) => {
        return (
          <Badge
            key={anomalyId}
            color="blue"
            component="button"
            style={{ cursor: "pointer" }}
            type="button"
            variant="light"
            onClick={() => {
              onSelectAnomaly(anomalyId);
            }}
          >
            {anomalyId}
          </Badge>
        );
      })}
    </Group>
  );
};

const violationList = (
  violations: readonly VerificationViolation[],
): ReactElement => {
  if (violations.length === 0) {
    return <Text>None</Text>;
  }

  return (
    <Stack gap={4}>
      {violations.map((violation) => {
        return (
          <Text
            key={`${violation.code}:${violation.field}:${violation.message}`}
            size="sm"
          >
            {violation.code} ({violation.field}): {violation.message}
          </Text>
        );
      })}
    </Stack>
  );
};

export const SynthesisPanel = ({
  onSelectAnomaly,
  synthesisAudit,
  synthesisContent,
}: SynthesisPanelProps): ReactElement => {
  const status = verificationBadge(synthesisAudit.mode);

  return (
    <Paper withBorder p="md" radius="md">
      <Stack gap="md">
        <Group align="center" justify="space-between">
          <Stack gap={2}>
            <Title order={3}>AI Synthesis</Title>
            <Text c="dimmed">
              Unverified hypotheses and suggested checks grounded in detected
              anomalies.
            </Text>
          </Stack>
          <Badge color={status.color} variant="light">
            {status.label}
          </Badge>
        </Group>
        <Stack gap="sm">
          {synthesisContent.hypotheses.length === 0 ? (
            <Text c="dimmed" size="sm">
              No hypotheses were returned.
            </Text>
          ) : (
            synthesisContent.hypotheses.map((item) => {
              return (
                <Paper
                  withBorder
                  p="xs"
                  key={`${item.hypothesis}::${item.suggested_check}`}
                >
                  <Stack gap="xs">
                    {anomalyPills(item.related_anomaly_ids, onSelectAnomaly)}
                    <Text size="sm">{item.hypothesis}</Text>
                    <Text size="sm">
                      <Text span fw={600}>
                        Suggested check:{" "}
                      </Text>
                      {item.suggested_check}
                    </Text>
                  </Stack>
                </Paper>
              );
            })
          )}
        </Stack>
        <Stack gap="xs">
          <Title order={3} size="h5">
            Data Limitations
          </Title>
          {synthesisContent.data_limitations.length === 0 ? (
            <Text c="dimmed" size="sm">
              No data limitations were recorded.
            </Text>
          ) : (
            synthesisContent.data_limitations.map((limitation) => {
              return (
                <Text key={limitation} size="sm">
                  {limitation}
                </Text>
              );
            })
          )}
        </Stack>
        <Stack gap="xs">
          <Title order={4}>Verification Audit</Title>
          <DataList orientation="vertical" size="md">
            <DataList.Item>
              <DataList.ItemLabel>Provider</DataList.ItemLabel>
              <DataList.ItemValue>{synthesisAudit.provider}</DataList.ItemValue>
            </DataList.Item>
            <DataList.Item>
              <DataList.ItemLabel>Mode</DataList.ItemLabel>
              <DataList.ItemValue>{synthesisAudit.mode}</DataList.ItemValue>
            </DataList.Item>
            <DataList.Item>
              <DataList.ItemLabel>Model</DataList.ItemLabel>
              <DataList.ItemValue>
                {synthesisAudit.model ?? "—"}
              </DataList.ItemValue>
            </DataList.Item>
            <DataList.Item>
              <DataList.ItemLabel>Attempts</DataList.ItemLabel>
              <DataList.ItemValue>{synthesisAudit.attempts}</DataList.ItemValue>
            </DataList.Item>
            <DataList.Item>
              <DataList.ItemLabel>Verifier passed</DataList.ItemLabel>
              <DataList.ItemValue>
                {synthesisAudit.verifierPassed ? "Yes" : "No"}
              </DataList.ItemValue>
            </DataList.Item>
            <DataList.Item>
              <DataList.ItemLabel>Violations caught</DataList.ItemLabel>
              <DataList.ItemValue>
                {violationList(synthesisAudit.violationsCaught)}
              </DataList.ItemValue>
            </DataList.Item>
            {synthesisAudit.fallbackReason === undefined ? null : (
              <DataList.Item>
                <DataList.ItemLabel>Fallback reason</DataList.ItemLabel>
                <DataList.ItemValue>
                  {synthesisAudit.fallbackReason}
                </DataList.ItemValue>
              </DataList.Item>
            )}
          </DataList>
        </Stack>
      </Stack>
    </Paper>
  );
};
