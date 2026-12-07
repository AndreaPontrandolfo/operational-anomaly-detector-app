import type { ReactElement } from "react";
import { BarChart } from "@mantine/charts";
import { Paper, SimpleGrid, Stack, Text, Title } from "@mantine/core";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { computeRuleBreakdown } from "@/engine/computeRuleBreakdown";
import type { AnalysisRun, RuleId } from "@/engine/schemas";

interface AnomalyChartsProps {
  run: AnalysisRun;
}

const ruleLabels = {
  ABNORMAL_TRANSACTION: "Abnormal",
  DUPLICATE_TRANSACTION: "Duplicates",
  REPEATED_FAILURES: "Failures",
  TOO_MANY_EVENTS: "Too many",
} as const satisfies Record<RuleId, string>;

const formatCount = (value: number): string => value.toLocaleString("en-US");

export const AnomalyCharts = ({ run }: AnomalyChartsProps): ReactElement => {
  const breakdown = computeRuleBreakdown(run.anomalies, run.triage);
  const timeline = run.timelineBuckets.map((bucket) => {
    return {
      anomalousEvents: bucket.anomalousEvents,
      label: bucket.label,
      transactions: bucket.transactions,
    };
  });
  const rules = breakdown.map((item) => {
    return {
      confirmed: item.confirmed,
      falsePositive: item.falsePositive,
      rule: ruleLabels[item.rule],
      underScrutiny: item.underScrutiny,
      unreviewed: item.unreviewed,
    };
  });

  return (
    <AppErrorBoundary>
      <SimpleGrid cols={{ base: 1, lg: 2 }}>
        <Paper withBorder p="md" radius="md">
          <Stack gap="sm">
            <Title order={2} size="h4">
              Activity & Anomalies Over Time
            </Title>
            {timeline.length === 0 ? (
              <Text c="dimmed" size="sm">
                This run has no timeline buckets.
              </Text>
            ) : (
              <BarChart
                withLegend
                withRightYAxis
                data={timeline}
                dataKey="label"
                h={280}
                valueFormatter={formatCount}
                series={[
                  {
                    color: "blue",
                    label: "Transactions",
                    name: "transactions",
                  },
                  {
                    color: "red",
                    label: "Anomalous events",
                    name: "anomalousEvents",
                    yAxisId: "right",
                  },
                ]}
              />
            )}
          </Stack>
        </Paper>
        <Paper withBorder p="md" radius="md">
          <Stack gap="sm">
            <Title order={2} size="h4">
              Breakdown by Rule
            </Title>
            <BarChart
              withLegend
              data={rules}
              dataKey="rule"
              h={280}
              type="stacked"
              valueFormatter={formatCount}
              series={[
                { color: "green", label: "Confirmed", name: "confirmed" },
                {
                  color: "orange",
                  label: "False Positive",
                  name: "falsePositive",
                },
                {
                  color: "yellow",
                  label: "Under scrutiny",
                  name: "underScrutiny",
                },
                { color: "gray", label: "Unreviewed", name: "unreviewed" },
              ]}
            />
          </Stack>
        </Paper>
      </SimpleGrid>
    </AppErrorBoundary>
  );
};
