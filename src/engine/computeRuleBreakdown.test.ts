import { describe, expect, test } from "vitest";
import { computeRuleBreakdown } from "./computeRuleBreakdown";
import type { Anomaly, RuleId, TriageEntry, TriageStatus } from "./schemas";

const buildAnomaly = (id: string, rule: RuleId): Anomaly => {
  return {
    accountId: "ACC-1001",
    eventIds: ["EVT-1"],
    evidenceRows: [],
    fingerprint: `fp-${id}`,
    id,
    measuredValue: 1,
    metadata: {},
    rowNumbers: [2],
    rule,
    severity: "medium",
    summary: "Flagged.",
    thresholdValue: 1,
    timestampEnd: "2026-03-01T00:00:00.000Z",
    timestampStart: "2026-03-01T00:00:00.000Z",
    title: "Anomaly",
    unit: "rows",
  };
};

const entry = (status: TriageStatus): TriageEntry => {
  return {
    note: "",
    status,
    updatedAt: "2026-03-01T00:00:00.000Z",
  };
};

describe("computeRuleBreakdown", () => {
  test("counts every rule and triage status, ignoring orphaned triage", () => {
    const anomalies = [
      buildAnomaly("ANM-001", "DUPLICATE_TRANSACTION"),
      buildAnomaly("ANM-002", "DUPLICATE_TRANSACTION"),
      buildAnomaly("ANM-003", "ABNORMAL_TRANSACTION"),
      buildAnomaly("ANM-004", "TOO_MANY_EVENTS"),
      buildAnomaly("ANM-005", "TOO_MANY_EVENTS"),
      buildAnomaly("ANM-006", "TOO_MANY_EVENTS"),
      buildAnomaly("ANM-007", "REPEATED_FAILURES"),
    ];
    const triage: Record<string, TriageEntry> = {
      "ANM-001": entry("confirmed"),
      "ANM-002": entry("unreviewed"),
      "ANM-003": entry("false_positive"),
      "ANM-004": entry("under_scrutiny"),
      "ANM-005": entry("confirmed"),
      "ANM-007": entry("under_scrutiny"),
      "ANM-999": entry("confirmed"),
    };

    expect(computeRuleBreakdown(anomalies, triage)).toStrictEqual([
      {
        confirmed: 1,
        falsePositive: 0,
        rule: "DUPLICATE_TRANSACTION",
        total: 2,
        underScrutiny: 0,
        unreviewed: 1,
      },
      {
        confirmed: 0,
        falsePositive: 1,
        rule: "ABNORMAL_TRANSACTION",
        total: 1,
        underScrutiny: 0,
        unreviewed: 0,
      },
      {
        confirmed: 1,
        falsePositive: 0,
        rule: "TOO_MANY_EVENTS",
        total: 3,
        underScrutiny: 1,
        unreviewed: 1,
      },
      {
        confirmed: 0,
        falsePositive: 0,
        rule: "REPEATED_FAILURES",
        total: 1,
        underScrutiny: 1,
        unreviewed: 0,
      },
    ]);
  });
});
