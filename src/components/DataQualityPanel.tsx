import { type ReactElement, useState } from "react";
import {
  Alert,
  Button,
  Collapse,
  Paper,
  ScrollArea,
  Stack,
  Table,
  Text,
} from "@mantine/core";
import type { DataQualityReport } from "@/engine/schemas";

interface DataQualityPanelProps {
  dataQuality: DataQualityReport;
}

const formatIssueCounts = (
  counts: DataQualityReport["issueCountsByReason"],
): string => {
  const entries = Object.entries(counts).toSorted(([left], [right]) =>
    left.localeCompare(right),
  );

  if (entries.length === 0) {
    return "No reason codes were recorded.";
  }

  return entries
    .map(([reason, count]) => `${reason}: ${String(count)}`)
    .join(" · ");
};

const formatRawFields = (
  raw: DataQualityReport["quarantinedRows"][number]["raw"],
): string => {
  const entries = Object.entries(raw).toSorted(([left], [right]) =>
    left.localeCompare(right),
  );

  if (entries.length === 0) {
    return "—";
  }

  return entries.map(([key, value]) => `${key}=${value}`).join(", ");
};

export const DataQualityPanel = ({
  dataQuality,
}: DataQualityPanelProps): ReactElement => {
  const [isOpen, setIsOpen] = useState(false);

  if (dataQuality.quarantinedCount === 0) {
    return (
      <Paper withBorder p="md" radius="md">
        <Text c="green" size="sm">
          Data quality checks passed.{" "}
          {dataQuality.validRows.toLocaleString("en-US")} valid rows and 0
          quarantined.
        </Text>
      </Paper>
    );
  }

  return (
    <Alert color="yellow" title="Data quality issues" variant="light">
      <Stack gap="sm">
        <Text size="sm">
          {dataQuality.quarantinedCount.toLocaleString("en-US")} of{" "}
          {dataQuality.totalRows.toLocaleString("en-US")} rows were quarantined
          ({dataQuality.validRows.toLocaleString("en-US")} valid).
        </Text>
        <Text size="sm">
          {formatIssueCounts(dataQuality.issueCountsByReason)}
        </Text>
        <Button
          size="compact-sm"
          variant="subtle"
          onClick={() => {
            setIsOpen((current) => !current);
          }}
        >
          {isOpen ? "Hide quarantined rows" : "Show quarantined rows"}
        </Button>
        <Collapse expanded={isOpen}>
          <ScrollArea>
            <Table highlightOnHover striped>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>CSV line</Table.Th>
                  <Table.Th>Reasons</Table.Th>
                  <Table.Th>Raw fields</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {dataQuality.quarantinedRows.map((row) => {
                  return (
                    <Table.Tr key={row.lineNumber}>
                      <Table.Td>{row.lineNumber}</Table.Td>
                      <Table.Td>{row.reasons.join("; ")}</Table.Td>
                      <Table.Td>
                        <Text
                          size="xs"
                          style={{
                            overflowWrap: "anywhere",
                            whiteSpace: "normal",
                          }}
                        >
                          {formatRawFields(row.raw)}
                        </Text>
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        </Collapse>
      </Stack>
    </Alert>
  );
};
