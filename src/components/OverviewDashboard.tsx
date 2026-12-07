import type { ReactElement } from "react";
import { AreaChart, DonutChart } from "@mantine/charts";
import {
  Button,
  EmptyState,
  Grid,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Stat,
  Table,
  Text,
  Title,
} from "@mantine/core";
import { IconChartBar } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import type { HistoricOverview, RuleId } from "@/engine/schemas";

interface OverviewDashboardProps {
  overview: HistoricOverview;
}

const ruleLabels = {
  ABNORMAL_TRANSACTION: "Abnormal",
  DUPLICATE_TRANSACTION: "Duplicates",
  REPEATED_FAILURES: "Failures",
  TOO_MANY_EVENTS: "Too many",
} as const satisfies Record<RuleId, string>;

const ruleColors = {
  ABNORMAL_TRANSACTION: "orange",
  DUPLICATE_TRANSACTION: "blue",
  REPEATED_FAILURES: "red",
  TOO_MANY_EVENTS: "yellow",
} as const satisfies Record<RuleId, string>;

const formatCount = (value: number): string => value.toLocaleString("en-US");

const formatRate = (value: number | null): string => {
  if (value === null) {
    return "N/A";
  }

  return `${(value * 100).toFixed(1)}%`;
};

const statCard = (label: string, value: string): ReactElement => {
  return (
    <Paper withBorder p="md" radius="md">
      <Stat>
        <Stat.Label>{label}</Stat.Label>
        <Stat.Value>{value}</Stat.Value>
      </Stat>
    </Paper>
  );
};

export const OverviewDashboard = ({
  overview,
}: OverviewDashboardProps): ReactElement => {
  if (overview.runCount === 0) {
    return (
      <Paper withBorder p="xl" radius="md">
        <EmptyState
          withIndicatorBackground
          description="Run a sample or upload a CSV to start building history."
          icon={<IconChartBar size={24} />}
          title="Not enough historical data yet"
        >
          <EmptyState.Actions>
            <Button component={Link} to="/new-analysis">
              New Analysis
            </Button>
          </EmptyState.Actions>
        </EmptyState>
      </Paper>
    );
  }

  const trendData = overview.trends.map((point) => {
    return {
      anomalies: point.anomalies,
      label: point.label,
      quarantinedRows: point.quarantinedRows,
    };
  });

  return (
    <Stack gap="lg">
      <Stack gap={4}>
        <Title order={1} size="h3">
          Overview
        </Title>
        <Text c="dimmed" size="sm">
          Historic trends across saved analyses.
        </Text>
      </Stack>
      <SimpleGrid cols={{ base: 1, lg: 4, sm: 2 }}>
        {statCard("Saved Runs", formatCount(overview.runCount))}
        {statCard("Rows Analyzed", formatCount(overview.totalRowsAnalyzed))}
        {statCard("Anomalies Flagged", formatCount(overview.totalAnomalies))}
        {statCard(
          "False-Positive Rate",
          formatRate(overview.overallFalsePositiveRate),
        )}
      </SimpleGrid>
      <AppErrorBoundary>
        <Grid>
          <Grid.Col span={{ base: 12, lg: 8 }}>
            <Paper withBorder p="md" radius="md">
              <Stack gap="sm">
                <Title order={2} size="h4">
                  Historic Trends
                </Title>
                <AreaChart
                  withGradient
                  withLegend
                  curveType="monotone"
                  data={trendData}
                  dataKey="label"
                  h={280}
                  valueFormatter={formatCount}
                  series={[
                    { color: "blue.6", label: "Anomalies", name: "anomalies" },
                    {
                      color: "indigo.3",
                      label: "Quarantined rows",
                      name: "quarantinedRows",
                    },
                  ]}
                />
              </Stack>
            </Paper>
          </Grid.Col>
          <Grid.Col span={{ base: 12, lg: 4 }}>
            <Paper withBorder p="md" radius="md">
              <Stack gap="sm">
                <Title order={2} size="h4">
                  Anomalies by Rule
                </Title>
                <Group justify="center">
                  <DonutChart
                    withTooltip
                    chartLabel={formatCount(overview.totalAnomalies)}
                    data={overview.ruleDistribution.map((item) => {
                      return {
                        color: ruleColors[item.rule],
                        name: ruleLabels[item.rule],
                        value: item.count,
                      };
                    })}
                  />
                </Group>
                <Table>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Rule</Table.Th>
                      <Table.Th>Flagged</Table.Th>
                      <Table.Th>Confirmed</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {overview.ruleDistribution.map((item) => {
                      return (
                        <Table.Tr key={item.rule}>
                          <Table.Td>{ruleLabels[item.rule]}</Table.Td>
                          <Table.Td>{formatCount(item.count)}</Table.Td>
                          <Table.Td>{formatCount(item.confirmed)}</Table.Td>
                        </Table.Tr>
                      );
                    })}
                  </Table.Tbody>
                </Table>
              </Stack>
            </Paper>
          </Grid.Col>
        </Grid>
      </AppErrorBoundary>
    </Stack>
  );
};
