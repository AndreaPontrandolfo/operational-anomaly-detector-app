import { DataTable, type DataTableSortStatus } from "mantine-datatable";
import { type ReactElement, useState } from "react";
import { MultiSelect, Text } from "@mantine/core";
import { DataTableTextFilter } from "@/components/DataTableTextFilter";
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
  false_positive: "red",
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
  triage,
}: AnomaliesTableProps): ReactElement => {
  const [idQuery, setIdQuery] = useState("");
  const [accountQuery, setAccountQuery] = useState("");
  const [rules, setRules] = useState<RuleId[]>([]);
  const [severities, setSeverities] = useState<Severity[]>([]);
  const [triageStatuses, setTriageStatuses] = useState<TriageStatus[]>([]);
  const [sortStatus, setSortStatus] = useState<DataTableSortStatus<Anomaly>>({
    columnAccessor: "id",
    direction: "asc",
  });

  const normalizedIdQuery = idQuery.trim().toLowerCase();
  const normalizedAccountQuery = accountQuery.trim().toLowerCase();
  const filtered = anomalies.filter((anomaly) => {
    if (
      normalizedIdQuery.length > 0 &&
      !anomaly.id.toLowerCase().includes(normalizedIdQuery)
    ) {
      return false;
    }

    if (rules.length > 0 && !rules.includes(anomaly.rule)) {
      return false;
    }

    if (severities.length > 0 && !severities.includes(anomaly.severity)) {
      return false;
    }

    if (
      normalizedAccountQuery.length > 0 &&
      !anomaly.accountId.toLowerCase().includes(normalizedAccountQuery)
    ) {
      return false;
    }

    return (
      triageStatuses.length === 0 ||
      triageStatuses.includes(triageStatusFor(triage, anomaly.id))
    );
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
    <DataTable
      highlightOnHover
      striped
      withTableBorder
      borderRadius="md"
      customRowAttributes={(anomaly) => ({ "data-anomaly-id": anomaly.id })}
      fetching={loading}
      idAccessor="id"
      minHeight={180}
      records={records}
      rowStyle={() => ({ cursor: "pointer" })}
      sortStatus={sortStatus}
      noRecordsText={
        anomalies.length === 0
          ? "No anomalies were flagged in this run."
          : "No anomalies match the current filters."
      }
      columns={[
        {
          accessor: "id",
          filter: (
            <DataTableTextFilter
              label="ID"
              placeholder="Filter by ID"
              value={idQuery}
              onChange={setIdQuery}
              onClear={() => {
                setIdQuery("");
              }}
            />
          ),
          filterPopoverProps: { width: 260 },
          filtering: normalizedIdQuery.length > 0,
          sortable: true,
          title: "ID",
        },
        {
          accessor: "rule",
          filter: (
            <MultiSelect
              clearable
              data={ruleOptions}
              label="Rule"
              placeholder="Filter by rule"
              value={rules}
              onChange={(value) => {
                setRules(value.filter(isRuleId));
              }}
            />
          ),
          filterPopoverProps: { width: 260 },
          filtering: rules.length > 0,
          render: (anomaly) => ruleLabels[anomaly.rule],
          sortable: true,
          title: "Rule",
        },
        {
          accessor: "severity",
          filter: (
            <MultiSelect
              clearable
              data={severityOptions}
              label="Severity"
              placeholder="Filter by severity"
              value={severities}
              onChange={(value) => {
                setSeverities(value.filter(isSeverity));
              }}
            />
          ),
          filterPopoverProps: { width: 260 },
          filtering: severities.length > 0,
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
        {
          accessor: "accountId",
          filter: (
            <DataTableTextFilter
              label="Account"
              placeholder="Filter by account"
              value={accountQuery}
              onChange={setAccountQuery}
              onClear={() => {
                setAccountQuery("");
              }}
            />
          ),
          filterPopoverProps: { width: 260 },
          filtering: normalizedAccountQuery.length > 0,
          sortable: true,
          title: "Account",
        },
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
          filter: (
            <MultiSelect
              clearable
              data={triageOptions}
              label="Triage Status"
              placeholder="Filter by triage status"
              value={triageStatuses}
              onChange={(value) => {
                setTriageStatuses(value.filter(isTriageStatus));
              }}
            />
          ),
          filterPopoverProps: { width: 260 },
          filtering: triageStatuses.length > 0,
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
      onSortStatusChange={setSortStatus}
      onRowClick={({ record }) => {
        onSelectAnomaly(record.id);
      }}
    />
  );
};
