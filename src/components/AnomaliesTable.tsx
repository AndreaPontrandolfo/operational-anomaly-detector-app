import { DataTable, type DataTableSortStatus } from "mantine-datatable";
import { type ReactElement, useEffect, useState } from "react";
import {
  Group,
  MultiSelect,
  Select,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import type {
  Anomaly,
  RuleId,
  Severity,
  TriageEntry,
  TriageStatus,
} from "@/engine/schemas";

interface AnomaliesTableProps {
  anomalies: readonly Anomaly[];
  loading: boolean;
  onSelectAnomaly: (anomalyId: string) => void;
  revealNonce: number;
  selectedAnomalyId: string | null;
  triage: Record<string, TriageEntry>;
}

const ruleLabels = {
  ABNORMAL_TRANSACTION: "Abnormal amount",
  DUPLICATE_TRANSACTION: "Duplicate transaction",
  REPEATED_FAILURES: "Repeated failures",
  TOO_MANY_EVENTS: "Too many events",
} as const satisfies Record<RuleId, string>;

const severityLabels = {
  high: "High",
  low: "Low",
  medium: "Medium",
} as const satisfies Record<Severity, string>;

const severityColors = {
  high: "red",
  low: "yellow",
  medium: "orange",
} as const satisfies Record<Severity, string>;

const severityRank = {
  high: 3,
  low: 1,
  medium: 2,
} as const satisfies Record<Severity, number>;

const triageLabels = {
  confirmed: "Confirmed",
  false_positive: "False positive",
  under_scrutiny: "Under scrutiny",
  unreviewed: "Unreviewed",
} as const satisfies Record<TriageStatus, string>;

const triageColors = {
  confirmed: "green",
  false_positive: "orange",
  under_scrutiny: "blue",
  unreviewed: "gray",
} as const satisfies Record<TriageStatus, string>;

const ruleOptions = (Object.entries(ruleLabels) as [RuleId, string][]).map(
  ([value, label]) => ({ label, value }),
);

const severityOptions = (
  Object.entries(severityLabels) as [Severity, string][]
).map(([value, label]) => ({ label, value }));

const triageOptions = (
  Object.entries(triageLabels) as [TriageStatus, string][]
).map(([value, label]) => ({ label, value }));

const isRuleId = (value: string): value is RuleId =>
  Object.hasOwn(ruleLabels, value);
const isSeverity = (value: string): value is Severity => {
  return Object.hasOwn(severityLabels, value);
};

const isTriageStatus = (value: string): value is TriageStatus => {
  return Object.hasOwn(triageLabels, value);
};

const triageStatusFor = (
  triage: Record<string, TriageEntry>,
  anomalyId: string,
): TriageStatus => {
  return triage[anomalyId]?.status ?? "unreviewed";
};

const formatQuantity = (value: number, unit: string): string => {
  return `${value.toLocaleString("en-US")} ${unit}`;
};

const compareValues = (
  left: number | string,
  right: number | string,
): number => {
  if (typeof left === "number" && typeof right === "number") {
    return left - right;
  }

  return String(left).localeCompare(String(right));
};

const sortValue = (
  anomaly: Anomaly,
  accessor: string,
  triage: Record<string, TriageEntry>,
): number | string => {
  switch (accessor) {
    case "accountId": {
      return anomaly.accountId;
    }
    case "id": {
      return anomaly.id;
    }
    case "measuredValue": {
      return anomaly.measuredValue;
    }
    case "rowNumbers": {
      return anomaly.rowNumbers[0] ?? 0;
    }
    case "rule": {
      return anomaly.rule;
    }
    case "severity": {
      return severityRank[anomaly.severity];
    }
    case "triageStatus": {
      return triageStatusFor(triage, anomaly.id);
    }
    default: {
      return anomaly.id;
    }
  }
};

export const AnomaliesTable = ({
  anomalies,
  loading,
  onSelectAnomaly,
  revealNonce,
  selectedAnomalyId,
  triage,
}: AnomaliesTableProps): ReactElement => {
  const [query, setQuery] = useState("");
  const [rules, setRules] = useState<RuleId[]>([]);
  const [severity, setSeverity] = useState<Severity | null>(null);
  const [triageFilter, setTriageFilter] = useState<TriageStatus | null>(null);
  const [sortStatus, setSortStatus] = useState<DataTableSortStatus<Anomaly>>({
    columnAccessor: "id",
    direction: "asc",
  });

  useEffect(() => {
    if (selectedAnomalyId === null || revealNonce === 0) {
      return;
    }

    const handle = window.requestAnimationFrame(() => {
      const node = document.querySelector(
        `[data-anomaly-id="${CSS.escape(selectedAnomalyId)}"]`,
      );

      if (node instanceof HTMLElement) {
        node.scrollIntoView({ block: "nearest" });
      }
    });

    return () => {
      window.cancelAnimationFrame(handle);
    };
  }, [revealNonce, selectedAnomalyId]);

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = anomalies.filter((anomaly) => {
    if (rules.length > 0 && !rules.includes(anomaly.rule)) {
      return false;
    }

    if (severity !== null && anomaly.severity !== severity) {
      return false;
    }

    if (
      triageFilter !== null &&
      triageStatusFor(triage, anomaly.id) !== triageFilter
    ) {
      return false;
    }

    if (normalizedQuery.length === 0) {
      return true;
    }

    const haystack = [anomaly.id, anomaly.accountId, ...anomaly.eventIds]
      .join(" ")
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
  const records = filtered.toSorted((left, right) => {
    const result = compareValues(
      sortValue(left, sortStatus.columnAccessor, triage),
      sortValue(right, sortStatus.columnAccessor, triage),
    );

    if (sortStatus.direction === "desc") {
      return -result;
    }

    return result;
  });

  return (
    <Stack gap="sm">
      <Group grow align="flex-end">
        <MultiSelect
          clearable
          data={ruleOptions}
          label="Rule"
          placeholder="All rules"
          value={rules}
          onChange={(value) => {
            setRules(value.filter(isRuleId));
          }}
        />
        <Select
          clearable
          data={severityOptions}
          label="Severity"
          placeholder="All severities"
          value={severity}
          onChange={(value) => {
            if (value === null) {
              setSeverity(null);

              return;
            }

            if (isSeverity(value)) {
              setSeverity(value);
            }
          }}
        />
        <Select
          clearable
          data={triageOptions}
          label="Triage Status"
          placeholder="All triage statuses"
          value={triageFilter}
          onChange={(value) => {
            if (value === null) {
              setTriageFilter(null);

              return;
            }

            if (isTriageStatus(value)) {
              setTriageFilter(value);
            }
          }}
        />
        <TextInput
          aria-label="Search anomalies"
          label="Search"
          placeholder="ID, account, or event"
          value={query}
          onChange={(event) => {
            setQuery(event.currentTarget.value);
          }}
        />
      </Group>
      <DataTable
        highlightOnHover
        striped
        withTableBorder
        idAccessor="id"
        minHeight={180}
        fetching={loading}
        records={records}
        sortStatus={sortStatus}
        borderRadius="md"
        customRowAttributes={(anomaly) => ({ "data-anomaly-id": anomaly.id })}
        rowStyle={() => ({ cursor: "pointer" })}
        noRecordsText={
          anomalies.length === 0
            ? "No anomalies were flagged in this run."
            : "No anomalies match the current filters."
        }
        columns={[
          { accessor: "id", sortable: true, title: "ID" },
          {
            accessor: "rule",
            render: (anomaly) => ruleLabels[anomaly.rule],
            sortable: true,
            title: "Rule",
          },
          {
            accessor: "severity",
            render: (anomaly) => {
              return (
                <Text c={severityColors[anomaly.severity]} fw={600} size="sm">
                  {severityLabels[anomaly.severity]}
                </Text>
              );
            },
            sortable: true,
            title: "Severity",
          },
          { accessor: "accountId", sortable: true, title: "Account" },
          {
            accessor: "measuredValue",
            render: (anomaly) => {
              return `${formatQuantity(anomaly.measuredValue, anomaly.unit)} vs ${formatQuantity(anomaly.thresholdValue, anomaly.unit)}`;
            },
            sortable: true,
            title: "Measured vs. Threshold",
          },
          {
            accessor: "rowNumbers",
            render: (anomaly) => anomaly.rowNumbers.join(", "),
            sortable: true,
            title: "CSV Lines",
          },
          {
            accessor: "triageStatus",
            render: (anomaly) => {
              const status = triageStatusFor(triage, anomaly.id);

              return (
                <Text c={triageColors[status]} fw={600} size="sm">
                  {triageLabels[status]}
                </Text>
              );
            },
            sortable: true,
            title: "Triage Status",
          },
        ]}
        rowBackgroundColor={(anomaly) => {
          if (anomaly.id === selectedAnomalyId) {
            return "blue.1";
          }

          return undefined;
        }}
        onSortStatusChange={setSortStatus}
        onRowClick={({ record }) => {
          onSelectAnomaly(record.id);
        }}
      />
    </Stack>
  );
};
