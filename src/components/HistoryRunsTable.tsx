import { DataTable } from "mantine-datatable";
import { type ReactElement, useState } from "react";
import { ActionIcon, Anchor, Badge } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { HistoryRunDownloadMenu } from "@/components/HistoryRunDownloadMenu";
import type { RunSummary } from "@/engine/schemas";

interface HistoryRunsTableProps {
  busy: boolean;
  onDeleteRun: (runId: string) => void;
  onError: (message: string) => void;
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

const presetLabels = {
  clean_baseline: "Clean Baseline",
  corrupted_feed: "Corrupted Feed",
  incident_burst: "Incident Burst",
} as const;

const formatPreset = (sampleId: string | undefined): string => {
  if (sampleId !== undefined && Object.hasOwn(presetLabels, sampleId)) {
    return presetLabels[sampleId as keyof typeof presetLabels];
  }

  return "None";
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
  onError,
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
          accessor: "id",
          title: "ID",
          render: (run) => {
            return (
              <Anchor
                component={Link}
                ff="monospace"
                size="sm"
                to={`/runs/${run.id}`}
              >
                {run.id}
              </Anchor>
            );
          },
        },
        {
          accessor: "sampleId",
          title: "Preset",
          render: (run) => {
            return (
              <Badge tt="none" variant="light">
                {formatPreset(run.sampleId)}
              </Badge>
            );
          },
        },
        {
          accessor: "createdAt",
          title: "Created",
          render: (run) => formatTimestamp(run.createdAt),
        },
        {
          accessor: "totalRows",
          title: "Rows",
          textAlign: "right",
        },
        {
          accessor: "malformedCount",
          title: "Malformed rows",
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
          accessor: "download",
          title: "Download",
          textAlign: "center",
          render: (run) => (
            <HistoryRunDownloadMenu run={run} onError={onError} />
          ),
        },
        {
          accessor: "delete",
          title: "Delete",
          textAlign: "center",
          render: (run) => {
            return (
              <ActionIcon
                aria-label={`Delete ${run.name}`}
                color="red"
                disabled={busy && pendingDeleteId !== run.id}
                loading={pendingDeleteId === run.id}
                variant="subtle"
                onClick={() => {
                  onDeleteRun(run.id);
                }}
              >
                <IconTrash size={16} />
              </ActionIcon>
            );
          },
        },
      ]}
      onPageChange={setPage}
    />
  );
};
