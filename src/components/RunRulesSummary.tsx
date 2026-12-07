import type { ReactElement } from "react";
import {
  Accordion,
  Anchor,
  Button,
  DataList,
  Drawer,
  Group,
  Stack,
  Text,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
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
  const [isOpen, { close, open }] = useDisclosure(false);

  return (
    <>
      <Group>
        <Button variant="default" onClick={open}>
          Rule Thresholds Used
        </Button>
      </Group>
      <Drawer
        opened={isOpen}
        position="right"
        title="Rule Thresholds Used"
        onClose={close}
      >
        <Stack gap="md">
          <Text c="dimmed" size="sm">
            This run keeps the thresholds it was created with. Change{" "}
            <Anchor component={Link} to="/settings">
              Settings
            </Anchor>{" "}
            to affect future analyses.
          </Text>
          <Accordion variant="contained">
            {ruleGroups.map((group) => {
              return (
                <Accordion.Item key={group.rule} value={group.rule}>
                  <Accordion.Control>{group.rule}</Accordion.Control>
                  <Accordion.Panel>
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
                  </Accordion.Panel>
                </Accordion.Item>
              );
            })}
          </Accordion>
        </Stack>
      </Drawer>
    </>
  );
};
