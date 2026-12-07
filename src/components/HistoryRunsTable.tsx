import { DataTable } from "mantine-datatable";
import { type ReactElement, useState } from "react";
import { ActionIcon, Badge, Button, Group, Text } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import type { RunSummary } from "@/engine/schemas";

interface HistoryRunsTableProps {
  busy: boolean;
  onDeleteRun: (runId: string) => void;
  pendingDeleteId: string | null;
  runs: readonly RunSummary[];
}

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

const formatSource = (source: RunSummary["source"]): string => {
  if (source === "sample") {
    return "Sample";
  }

  return "Upload";
};

const formatFalsePositiveRate = (
  falsePositiveRate: RunSummary["falsePositiveRate"],
): string => {
  if (falsePositiveRate === null) {
    return "N/A";
  }

  return `${(falsePositiveRate * 100).toFixed(1)}%`;
};

export const HistoryRunsTable = ({
  busy,
  onDeleteRun,
  pendingDeleteId,
  runs,
}: HistoryRunsTableProps): ReactElement => {
  const [page, setPage] = useState(1);
  const pageSize = 10;

  return (
    <DataTable
      highlightOnHover
      withTableBorder
      withColumnBorders
      borderRadius="md"
      minHeight={150}
      noRecordsText="No saved runs yet"
      records={[...runs]}
      recordsPerPage={pageSize}
      totalRecords={runs.length}
      idAccessor="id"
      page={page}
      columns={[
        {
          accessor: "name",
          title: "Run",
          render: (run) => {
            return (
              <Text fw={600} lineClamp={1} size="sm">
                {run.name}
              </Text>
            );
          },
        },
        {
          accessor: "createdAt",
          title: "Created",
          render: (run) => formatTimestamp(run.createdAt),
        },
        {
          accessor: "source",
          title: "Source",
          render: (run) => {
            return (
              <Badge color="gray" variant="light">
                {formatSource(run.source)}
              </Badge>
            );
          },
        },
        {
          accessor: "totalRows",
          title: "Rows",
          textAlign: "right",
        },
        {
          accessor: "anomalyCount",
          title: "Anomalies",
          textAlign: "right",
        },
        {
          accessor: "falsePositiveRate",
          title: "False positive rate",
          render: (run) => formatFalsePositiveRate(run.falsePositiveRate),
        },
        {
          accessor: "actions",
          title: "",
          render: (run) => {
            return (
              <Group gap="xs" justify="flex-end" wrap="nowrap">
                <Button
                  component={Link}
                  size="compact-xs"
                  to={`/runs/${run.id}`}
                  variant="light"
                >
                  Open
                </Button>
                <ActionIcon
                  aria-label={`Delete ${run.name}`}
                  color="gray"
                  disabled={busy && pendingDeleteId !== run.id}
                  loading={pendingDeleteId === run.id}
                  variant="subtle"
                  onClick={() => {
                    onDeleteRun(run.id);
                  }}
                >
                  <IconTrash size={16} />
                </ActionIcon>
              </Group>
            );
          },
        },
      ]}
      onPageChange={setPage}
    />
  );
};
