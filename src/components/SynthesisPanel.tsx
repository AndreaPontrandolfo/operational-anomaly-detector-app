import { type ReactElement, useState } from "react";
import {
  Alert,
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
  HallucinationSimulationResult,
  SynthesisAudit,
  SynthesisContent,
  VerificationViolation,
} from "@/engine/schemas";

interface SynthesisPanelProps {
  onDismissSimulation: () => void;
  onRegenerate: () => void;
  onSelectAnomaly: (anomalyId: string) => void;
  onSimulate: () => void;
  regenerating: boolean;
  simulation: HallucinationSimulationResult | null;
  stale: boolean;
  synthesisAudit: SynthesisAudit;
  synthesisContent: SynthesisContent;
  simulating: boolean;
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

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};

const isUnknownArray = (value: unknown): value is readonly unknown[] => {
  return Array.isArray(value);
};

const readFlawedClaims = (payload: unknown): string[] => {
  if (!isRecord(payload) || !isUnknownArray(payload.measured_facts)) {
    return [];
  }

  const claims: string[] = [];

  for (const fact of payload.measured_facts) {
    if (isRecord(fact) && typeof fact.statement === "string") {
      claims.push(fact.statement);
    }
  }

  return claims;
};

const anomalyPills = (
  anomalyIds: readonly string[],
  onSelectAnomaly: (anomalyId: string) => void,
  linksDisabled: boolean,
): ReactElement | null => {
  if (anomalyIds.length === 0) {
    return null;
  }

  return (
    <Group gap={6}>
      {anomalyIds.map((anomalyId) => {
        if (linksDisabled) {
          return (
            <Badge
              key={anomalyId}
              color="gray"
              title="Regenerate synthesis to link updated anomaly IDs"
              variant="light"
            >
              {anomalyId}
            </Badge>
          );
        }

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

const simulationPanel = (
  simulation: HallucinationSimulationResult,
  onDismiss: () => void,
  onSelectAnomaly: (anomalyId: string) => void,
): ReactElement => {
  const claims = readFlawedClaims(simulation.simulatedPayload);

  return (
    <Alert
      withCloseButton
      color="orange"
      title="Hallucination Simulation"
      variant="light"
      onClose={onDismiss}
    >
      <Stack gap="sm">
        <Text fw={600} size="sm">
          Synthetic flawed claims
        </Text>
        {claims.length === 0 ? (
          <Text ff="monospace" size="xs" style={{ whiteSpace: "pre-wrap" }}>
            {JSON.stringify(simulation.simulatedPayload, null, 2)}
          </Text>
        ) : (
          claims.map((claim) => {
            return (
              <Text key={claim} size="sm">
                {claim}
              </Text>
            );
          })
        )}
        <Text fw={600} size="sm">
          Violations caught by verifySynthesis
        </Text>
        {violationList(simulation.caughtViolations)}
        <Group gap="xs">
          <Text fw={600} size="sm">
            Verified fallback output
          </Text>
          <Badge
            color={simulation.fallbackVerified ? "green" : "red"}
            variant="light"
          >
            {simulation.fallbackVerified ? "Verified" : "Verifier failed"}
          </Badge>
        </Group>
        {simulation.fallbackContent.measured_facts.map((fact) => {
          return (
            <Stack
              key={`${fact.statement}::${fact.anomaly_ids.join(",")}`}
              gap={4}
            >
              <Text size="sm">{fact.statement}</Text>
              {anomalyPills(fact.anomaly_ids, onSelectAnomaly, false)}
            </Stack>
          );
        })}
        {simulation.fallbackContent.data_limitations.map((limitation) => {
          return (
            <Text key={limitation} c="dimmed" size="sm">
              {limitation}
            </Text>
          );
        })}
      </Stack>
    </Alert>
  );
};

export const SynthesisPanel = ({
  onDismissSimulation,
  onRegenerate,
  onSelectAnomaly,
  onSimulate,
  regenerating,
  simulation,
  stale,
  synthesisAudit,
  synthesisContent,
  simulating,
}: SynthesisPanelProps): ReactElement => {
  const [isAuditOpen, setIsAuditOpen] = useState(false);
  const status = verificationBadge(synthesisAudit.mode);

  return (
    <Paper withBorder p="md" radius="md">
      <Stack gap="md">
        <Group justify="space-between" align="flex-start">
          <Group gap="xs">
            <Badge color={status.color} variant="light">
              {status.label}
            </Badge>
            {stale ? (
              <Badge color="yellow" variant="light">
                Stale — thresholds changed
              </Badge>
            ) : null}
          </Group>
          <Group gap="xs">
            <Button loading={regenerating} onClick={onRegenerate}>
              Regenerate
            </Button>
            <Button
              color="orange"
              loading={simulating}
              variant="light"
              onClick={onSimulate}
            >
              Simulate Hallucination
            </Button>
          </Group>
        </Group>

        {simulation === null
          ? null
          : simulationPanel(simulation, onDismissSimulation, onSelectAnomaly)}

        <SimpleGrid cols={{ base: 1, md: 2 }}>
          <Stack gap="sm">
            <Title order={2} size="h4">
              {stale
                ? "Measured Facts (Stale — regenerate)"
                : "Measured Facts (Verified)"}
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
                    {anomalyPills(fact.anomaly_ids, onSelectAnomaly, stale)}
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
                      {anomalyPills(
                        item.related_anomaly_ids,
                        onSelectAnomaly,
                        stale,
                      )}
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
          <Group>
            <Button
              size="compact-sm"
              variant="subtle"
              onClick={() => {
                setIsAuditOpen((isOpen) => !isOpen);
              }}
            >
              {isAuditOpen ? "Hide Verification Audit" : "Verification Audit"}
            </Button>
          </Group>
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
