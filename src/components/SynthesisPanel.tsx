import { type ReactElement, useState } from "react";
import {
  Badge,
  Button,
  Collapse,
  Group,
  Paper,
  SimpleGrid,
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
    return (
      <Text c="dimmed" size="sm">
        None.
      </Text>
    );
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
  const [isAuditOpen, setIsAuditOpen] = useState(false);
  const status = verificationBadge(synthesisAudit.mode);

  return (
    <Paper withBorder p="md" radius="md">
      <Stack gap="md">
        <Badge color={status.color} variant="light">
          {status.label}
        </Badge>
        <SimpleGrid cols={{ base: 1, md: 2 }}>
          <Stack gap="sm">
            <Title order={2} size="h4">
              Measured Facts (Verified)
            </Title>
            {synthesisContent.measured_facts.length === 0 ? (
              <Text c="dimmed" size="sm">
                No measured facts were returned.
              </Text>
            ) : (
              synthesisContent.measured_facts.map((fact) => {
                return (
                  <Stack
                    key={`${fact.statement}::${fact.anomaly_ids.join(",")}`}
                    gap={6}
                  >
                    <Text size="sm">{fact.statement}</Text>
                    {anomalyPills(fact.anomaly_ids, onSelectAnomaly)}
                  </Stack>
                );
              })
            )}
          </Stack>
          <Stack gap="md">
            <Stack gap="sm">
              <Title order={2} size="h4">
                Unverified Hypotheses
              </Title>
              {synthesisContent.hypotheses.length === 0 ? (
                <Text c="dimmed" size="sm">
                  No hypotheses were returned.
                </Text>
              ) : (
                synthesisContent.hypotheses.map((item) => {
                  return (
                    <Stack
                      key={`${item.hypothesis}::${item.suggested_check}`}
                      gap={6}
                    >
                      <Text size="sm">{item.hypothesis}</Text>
                      <Text size="sm">
                        <Text span fw={600}>
                          Suggested check:{" "}
                        </Text>
                        {item.suggested_check}
                      </Text>
                      {anomalyPills(item.related_anomaly_ids, onSelectAnomaly)}
                    </Stack>
                  );
                })
              )}
            </Stack>
            <Stack gap="sm">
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
          </Stack>
        </SimpleGrid>
        <Stack gap="xs">
          <Button
            size="compact-sm"
            variant="subtle"
            onClick={() => {
              setIsAuditOpen((isOpen) => !isOpen);
            }}
          >
            {isAuditOpen ? "Hide Verification Audit" : "Verification Audit"}
          </Button>
          <Collapse expanded={isAuditOpen}>
            <Stack gap={4}>
              <Text size="sm">Provider: {synthesisAudit.provider}</Text>
              <Text size="sm">Mode: {synthesisAudit.mode}</Text>
              <Text size="sm">Model: {synthesisAudit.model ?? "—"}</Text>
              <Text size="sm">Attempts: {synthesisAudit.attempts}</Text>
              <Text size="sm">
                verifierPassed:{" "}
                {synthesisAudit.verifierPassed ? "true" : "false"}
              </Text>
              <Text size="sm">violationsCaught:</Text>
              {violationList(synthesisAudit.violationsCaught)}
              {synthesisAudit.fallbackReason === undefined ? null : (
                <Text size="sm">
                  fallbackReason: {synthesisAudit.fallbackReason}
                </Text>
              )}
            </Stack>
          </Collapse>
        </Stack>
      </Stack>
    </Paper>
  );
};
