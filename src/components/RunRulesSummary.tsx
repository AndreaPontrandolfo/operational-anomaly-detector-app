import type { ReactElement } from "react";
import {
  Accordion,
  Anchor,
  DataList,
  SimpleGrid,
  Stack,
  Text,
} from "@mantine/core";
import { Link } from "@tanstack/react-router";
import type { RuleId, RuleThresholds } from "@/engine/schemas";

interface RunRulesSummaryProps {
  thresholds: RuleThresholds;
}

interface ThresholdField {
  format: (value: number) => string;
  key: keyof RuleThresholds;
  label: string;
}

interface RuleGroup {
  fields: readonly ThresholdField[];
  rule: RuleId;
}

const formatCount = String;

const ruleGroups: readonly RuleGroup[] = [
  {
    fields: [
      {
        format: (value) => `${formatCount(value)} seconds`,
        key: "duplicateWindowSeconds",
        label: "Near-duplicate window",
      },
    ],
    rule: "DUPLICATE_TRANSACTION",
  },
  {
    fields: [
      {
        format: formatCount,
        key: "abnormalHardCap",
        label: "Amount hard cap",
      },
      {
        format: formatCount,
        key: "madMultiplier",
        label: "MAD multiplier",
      },
      {
        format: formatCount,
        key: "minSampleSize",
        label: "Minimum sample size",
      },
    ],
    rule: "ABNORMAL_TRANSACTION",
  },
  {
    fields: [
      {
        format: formatCount,
        key: "maxEventsInWindow",
        label: "Max events in window",
      },
      {
        format: (value) => `${formatCount(value)} minutes`,
        key: "eventWindowMinutes",
        label: "Rolling window",
      },
    ],
    rule: "TOO_MANY_EVENTS",
  },
  {
    fields: [
      {
        format: formatCount,
        key: "minFailuresInWindow",
        label: "Min failed events",
      },
      {
        format: (value) => `${formatCount(value)} minutes`,
        key: "failureWindowMinutes",
        label: "Rolling window",
      },
    ],
    rule: "REPEATED_FAILURES",
  },
];

export const RunRulesSummary = ({
  thresholds,
}: RunRulesSummaryProps): ReactElement => {
  return (
    <Accordion variant="contained">
      <Accordion.Item value="thresholds">
        <Accordion.Control>Rule Thresholds Used</Accordion.Control>
        <Accordion.Panel>
          <Stack gap="md">
            <Text c="dimmed" size="sm">
              This run keeps the thresholds it was created with. Change{" "}
              <Anchor component={Link} to="/settings">
                Settings
              </Anchor>{" "}
              to affect future analyses.
            </Text>
            <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
              {ruleGroups.map((group) => {
                return (
                  <Stack key={group.rule} gap="xs">
                    <Text fw={700} size="sm">
                      {group.rule}
                    </Text>
                    <DataList withDivider size="sm">
                      {group.fields.map((field) => {
                        return (
                          <DataList.Item key={field.key}>
                            <DataList.ItemLabel>
                              {field.label}
                            </DataList.ItemLabel>
                            <DataList.ItemValue>
                              {field.format(thresholds[field.key])}
                            </DataList.ItemValue>
                          </DataList.Item>
                        );
                      })}
                    </DataList>
                  </Stack>
                );
              })}
            </SimpleGrid>
          </Stack>
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
};
