import { describe, expect, test } from "vitest";
import { computeHistoricOverview } from "./computeHistoricOverview";
import { type AnalysisRun, DEFAULT_THRESHOLDS } from "./schemas";

const buildRun = (
  id: string,
  createdAt: string,
  overrides: Partial<Pick<AnalysisRun, "anomalies" | "dataQuality" | "triage">>,
): AnalysisRun => {
  return {
    anomalies: overrides.anomalies ?? [],
    createdAt,
    dataQuality: overrides.dataQuality ?? {
      detectedHeaders: ["event_id"],
      issueCountsByReason: {},
      mappedAliases: {},
      quarantinedCount: 0,
      quarantinedRows: [],
      totalRows: 10,
      validRows: 10,
    },
    id,
    name: `Run ${id}`,
    rawCsv: "event_id\nEVT-1\n",
    source: "upload",
    synthesis: {
      audit: {
        attempts: 1,
        generatedAt: createdAt,
        mode: "demo",
        provider: "deterministic",
        verifierPassed: true,
        violationsCaught: [],
      },
      content: {
        data_limitations: ["0 rows were quarantined."],
        hypotheses: [],
        measured_facts: [],
      },
    },
    thresholds: DEFAULT_THRESHOLDS,
    timelineBuckets: [],
    triage: overrides.triage ?? {},
    updatedAt: createdAt,
  };
};

describe("computeHistoricOverview", () => {
  test("returns an empty overview when there are no runs", () => {
    expect(computeHistoricOverview([])).toMatchObject({
      overallFalsePositiveRate: null,
      runCount: 0,
      totalAnomalies: 0,
      totalQuarantinedRows: 0,
      totalRowsAnalyzed: 0,
      trends: [],
    });
    expect(computeHistoricOverview([]).ruleDistribution).toHaveLength(4);
  });

  test("sorts trends, disambiguates labels, and aggregates triage", () => {
    const later = buildRun("run-b", "2026-06-02T00:00:00.000Z", {
      anomalies: [
        {
          accountId: "ACC-1",
          eventIds: ["EVT-1"],
          evidenceRows: [],
          fingerprint: "fp-1",
          id: "ANM-001",
          measuredValue: 2,
          metadata: {},
          rowNumbers: [2],
          rule: "DUPLICATE_TRANSACTION",
          severity: "high",
          summary: "Duplicate",
          thresholdValue: 60,
          timestampEnd: "2026-06-02T00:00:00.000Z",
          timestampStart: "2026-06-02T00:00:00.000Z",
          title: "Duplicate",
          unit: "count",
        },
      ],
      dataQuality: {
        detectedHeaders: ["event_id"],
        issueCountsByReason: {},
        mappedAliases: {},
        quarantinedCount: 2,
        quarantinedRows: [],
        totalRows: 20,
        validRows: 18,
      },
      triage: {
        "ANM-001": {
          note: "",
          status: "false_positive",
          updatedAt: "2026-06-02T00:00:00.000Z",
        },
        "ANM-999": {
          note: "orphan",
          status: "confirmed",
          updatedAt: "2026-06-02T00:00:00.000Z",
        },
      },
    });
    const earlier = buildRun("run-a", "2026-06-02T12:00:00.000Z", {});
    const overview = computeHistoricOverview([later, earlier]);

    expect(overview.runCount).toBe(2);
    expect(overview.totalRowsAnalyzed).toBe(30);
    expect(overview.totalQuarantinedRows).toBe(2);
    expect(overview.totalAnomalies).toBe(1);
    expect(overview.overallFalsePositiveRate).toBe(1);
    expect(overview.trends.map((point) => point.label)).toStrictEqual([
      "2026-06-02",
      "2026-06-02 #2",
    ]);
    expect(overview.trends[0]?.runId).toBe("run-b");
    expect(
      overview.ruleDistribution.find(
        (item) => item.rule === "DUPLICATE_TRANSACTION",
      ),
    ).toMatchObject({ confirmed: 0, count: 1, falsePositive: 1 });
  });
});
