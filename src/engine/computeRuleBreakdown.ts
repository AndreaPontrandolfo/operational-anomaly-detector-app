import type {
  Anomaly,
  RuleBreakdownItem,
  RuleId,
  TriageEntry,
  TriageStatus,
} from "./schemas";

const ruleIds = [
  "DUPLICATE_TRANSACTION",
  "ABNORMAL_TRANSACTION",
  "TOO_MANY_EVENTS",
  "REPEATED_FAILURES",
] as const satisfies readonly RuleId[];

const emptyCounts = (): Omit<RuleBreakdownItem, "rule"> => {
  return {
    confirmed: 0,
    falsePositive: 0,
    total: 0,
    underScrutiny: 0,
    unreviewed: 0,
  };
};

const addStatus = (
  counts: Omit<RuleBreakdownItem, "rule">,
  status: TriageStatus,
): void => {
  counts.total = counts.total + 1;

  switch (status) {
    case "confirmed": {
      counts.confirmed = counts.confirmed + 1;
      break;
    }
    case "false_positive": {
      counts.falsePositive = counts.falsePositive + 1;
      break;
    }
    case "under_scrutiny": {
      counts.underScrutiny = counts.underScrutiny + 1;
      break;
    }
    case "unreviewed": {
      counts.unreviewed = counts.unreviewed + 1;
      break;
    }
  }
};

export const computeRuleBreakdown = (
  anomalies: readonly Anomaly[],
  triage: Record<string, TriageEntry>,
): RuleBreakdownItem[] => {
  return ruleIds.map((rule) => {
    const counts = emptyCounts();

    for (const anomaly of anomalies) {
      if (anomaly.rule !== rule) {
        continue;
      }

      addStatus(counts, triage[anomaly.id]?.status ?? "unreviewed");
    }

    return {
      ...counts,
      rule,
    };
  });
};
