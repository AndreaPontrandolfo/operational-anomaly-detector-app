import { DataTable, type DataTableSortStatus } from "mantine-datatable";
import { type ReactElement, useState } from "react";
import {
  Badge,
  Group,
  MultiSelect,
  Paper,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import type { DataQualityReport, MalformedRow } from "@/engine/schemas";

interface DataQualityPanelProps {
  dataQuality: DataQualityReport;
}

const pageSize = 10;

const formatRawFields = (raw: MalformedRow["raw"]): string => {
  const entries = Object.entries(raw).toSorted(([left], [right]) =>
    left.localeCompare(right),
  );

  if (entries.length === 0) {
    return "—";
  }

  return entries.map(([key, value]) => `${key}=${value}`).join(", ");
};

const compareRows = (
  left: MalformedRow,
  right: MalformedRow,
  accessor: string,
): number => {
  if (accessor === "reasons") {
    return left.reasons.join(", ").localeCompare(right.reasons.join(", "));
  }

  return left.lineNumber - right.lineNumber;
};

export const DataQualityPanel = ({
  dataQuality,
}: DataQualityPanelProps): ReactElement => {
  const [selectedReasons, setSelectedReasons] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [sortStatus, setSortStatus] = useState<
    DataTableSortStatus<MalformedRow>
  >({
    columnAccessor: "lineNumber",
    direction: "asc",
  });

  const reasonOptions = Object.entries(dataQuality.issueCountsByReason)
    .toSorted(([left], [right]) => left.localeCompare(right))
    .map(([reason, count]) => {
      return {
        label: `${reason} (${String(count)})`,
        value: reason,
      };
    });

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = dataQuality.malformedRows.filter((row) => {
    if (
      selectedReasons.length > 0 &&
      !row.reasons.some((reason) => selectedReasons.includes(reason))
    ) {
      return false;
    }

    if (normalizedQuery.length === 0) {
      return true;
    }

    const haystack = [
      String(row.lineNumber),
      ...row.reasons,
      formatRawFields(row.raw),
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });

  const sorted = filtered.toSorted((left, right) => {
    const result = compareRows(left, right, sortStatus.columnAccessor);

    return sortStatus.direction === "desc" ? -result : result;
  });

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * pageSize;
  const pageRecords = sorted.slice(start, start + pageSize);

  const summaryText =
    dataQuality.malformedCount === 0
      ? `All ${dataQuality.totalRows.toLocaleString("en-US")} rows passed validation.`
      : `${dataQuality.malformedCount.toLocaleString("en-US")} of ${dataQuality.totalRows.toLocaleString("en-US")} rows were malformed (${dataQuality.validRows.toLocaleString("en-US")} valid).`;

  return (
    <Paper withBorder p="sm" radius="md">
      <Stack gap="sm">
        <Group align="center" justify="space-between">
          <Title order={2} size="h4">
            Malformed Rows
          </Title>
          <Text c="dimmed" size="sm">
            {summaryText}
          </Text>
        </Group>
        {dataQuality.malformedRows.length === 0 ? null : (
          <Group grow align="flex-end">
            <MultiSelect
              clearable
              data={reasonOptions}
              label="Reason"
              placeholder="All reasons"
              value={selectedReasons}
              onChange={(value) => {
                setSelectedReasons(value);
                setPage(1);
              }}
            />
            <TextInput
              aria-label="Search malformed rows"
              label="Search"
              placeholder="CSV line, reason, or raw field"
              value={query}
              onChange={(event) => {
                setQuery(event.currentTarget.value);
                setPage(1);
              }}
            />
          </Group>
        )}
        <DataTable
          highlightOnHover
          striped
          withTableBorder
          borderRadius="md"
          idAccessor="lineNumber"
          minHeight={140}
          page={currentPage}
          records={pageRecords}
          recordsPerPage={pageSize}
          sortStatus={sortStatus}
          totalRecords={sorted.length}
          noRecordsText={
            dataQuality.malformedRows.length === 0
              ? "No malformed rows were found in this run."
              : "No malformed rows match the current filters."
          }
          columns={[
            {
              accessor: "lineNumber",
              sortable: true,
              title: "CSV Line",
              width: 110,
            },
            {
              accessor: "reasons",
              noWrap: true,
              render: (row) => {
                return (
                  <Group gap={6} wrap="wrap">
                    {row.reasons.map((reason) => {
                      return (
                        <Badge
                          key={reason}
                          color="yellow"
                          styles={{ label: { overflow: "visible" } }}
                          variant="light"
                        >
                          {reason}
                        </Badge>
                      );
                    })}
                  </Group>
                );
              },
              sortable: true,
              title: "Reasons",
              width: 220,
            },
            {
              accessor: "raw",
              render: (row) => {
                return (
                  <Text
                    ff="monospace"
                    size="xs"
                    style={{
                      overflowWrap: "anywhere",
                      whiteSpace: "normal",
                    }}
                  >
                    {formatRawFields(row.raw)}
                  </Text>
                );
              },
              title: "Raw Fields",
            },
          ]}
          onPageChange={setPage}
          onSortStatusChange={setSortStatus}
        />
      </Stack>
    </Paper>
  );
};
