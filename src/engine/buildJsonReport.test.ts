import { describe, expect, test } from "vitest";
import { buildJsonReport } from "./buildJsonReport";
import { computeFalsePositiveRate } from "./computeFalsePositiveRate";
import {
  type AnalysisRun,
  DEFAULT_THRESHOLDS,
  type TriageStatus,
} from "./schemas";

const CREATED_AT = "2026-03-01T00:00:00.000Z";
const UPDATED_AT = "2026-03-02T00:00:00.000Z";

const buildRun = (primaryStatus: TriageStatus): AnalysisRun => {
  return {
    anomalies: [
      {
        accountId: "ACC-1004",
        eventIds: ["EVT-2041"],
        evidenceRows: [
          {
            accountId: "ACC-1004",
            amount: 42,
            currency: "USD",
            eventId: "EVT-2041",
            lineNumber: 14,
            status: "completed",
            timestamp: CREATED_AT,
          },
        ],
        fingerprint: "fp-ANM-001",
        id: "ANM-001",
        measuredValue: 2,
        metadata: { windowSeconds: 30 },
        rowNumbers: [14, 15],
        rule: "DUPLICATE_TRANSACTION",
        severity: "high",
        summary: "Two completed payments share amount, currency, and account.",
        thresholdValue: DEFAULT_THRESHOLDS.duplicateWindowSeconds,
        timestampEnd: "2026-03-01T00:00:30.000Z",
        timestampStart: CREATED_AT,
        title: "Duplicate transaction",
        unit: "events",
      },
    ],
    createdAt: CREATED_AT,
    dataQuality: {
      detectedHeaders: ["event_id", "amount"],
      issueCountsByReason: { missing_timestamp: 1 },
      mappedAliases: { event_id: "eventId" },
      quarantinedCount: 1,
      quarantinedRows: [
        {
          lineNumber: 9,
          raw: { event_id: "EVT-9" },
          reasons: ["missing timestamp"],
        },
      ],
      totalRows: 80,
      validRows: 79,
    },
    id: "run-incident-1",
    name: "Incident Burst",
    rawCsv: "RAW_CSV_SHOULD_NOT_LEAK\nevent_id,amount\n",
    sampleId: "incident_burst",
    source: "sample",
    synthesis: {
      audit: {
        attempts: 2,
        fallbackReason: "Verifier rejected the drafted synthesis.",
        generatedAt: "2026-03-02T12:00:00.000Z",
        mode: "fallback",
        model: "gemini-2.5-flash",
        provider: "demo",
        verifierPassed: true,
        violationsCaught: [
          {
            code: "UNKNOWN_ANOMALY_ID",
            field: "measured_facts[0].anomaly_ids",
            message: "Cited ANM-999, which is not in this run.",
          },
        ],
      },
      content: {
        data_limitations: ["1 row was quarantined before detection."],
        hypotheses: [
          {
            hypothesis: "The repeated records are likely one payment.",
            related_anomaly_ids: ["ANM-001"],
            suggested_check: "Compare rows 14 and 15.",
          },
        ],
        measured_facts: [
          {
            anomaly_ids: ["ANM-001"],
            statement: "ANM-001 covers CSV lines 14 and 15.",
          },
        ],
      },
      stale: false,
    },
    thresholds: DEFAULT_THRESHOLDS,
    timelineBuckets: [
      {
        anomalousEvents: 1,
        label: "2026-03-01 00:00",
        timestampIso: CREATED_AT,
        transactions: 4,
      },
    ],
    triage: {
      "ANM-001": {
        note: "checked a|b",
        status: primaryStatus,
        updatedAt: "2026-03-02T01:00:00.000Z",
      },
      "ANM-999": {
        note: "orphan label",
        status: "false_positive",
        updatedAt: "2026-03-02T01:05:00.000Z",
      },
    },
    updatedAt: UPDATED_AT,
  };
};

describe("buildJsonReport", () => {
  test("exports an audited snapshot without rawCsv", () => {
    const run = buildRun("confirmed");
    const sibling = buildRun("false_positive");
    const parsed: unknown = JSON.parse(buildJsonReport(run));
    const { rawCsv, ...snapshot } = run;

    expect(rawCsv).toContain("RAW_CSV_SHOULD_NOT_LEAK");
    expect(parsed).toStrictEqual({
      ...snapshot,
      falsePositiveRate: 0,
    });
    expect(parsed).toStrictEqual({
      ...snapshot,
      falsePositiveRate: computeFalsePositiveRate(run.triage, run.anomalies),
    });

    const falsePositiveParsed: unknown = JSON.parse(buildJsonReport(sibling));

    expect(falsePositiveParsed).toStrictEqual({
      ...snapshot,
      falsePositiveRate: 1,
      triage: sibling.triage,
    });

    const serialized = buildJsonReport(run);

    expect(serialized).not.toContain("RAW_CSV_SHOULD_NOT_LEAK");
    expect(serialized).toContain('"id": "run-incident-1"');
    expect(serialized).toContain('"name": "Incident Burst"');
    expect(serialized).toContain('"falsePositiveRate": 0');
    expect(serialized).toContain('"quarantinedCount": 1');
    expect(serialized).toContain('"ANM-001"');
    expect(serialized).toContain('"checked a|b"');
    expect(serialized).toContain('"verifierPassed": true');
    expect(serialized).toContain('"mode": "fallback"');
  });

  test("sets falsePositiveRate to null when nothing is confirmed or false positive", () => {
    const run = buildRun("investigate");
    const parsed: unknown = JSON.parse(buildJsonReport(run));
    const { rawCsv, ...snapshot } = run;

    expect(rawCsv).toContain("RAW_CSV_SHOULD_NOT_LEAK");

    expect(parsed).toStrictEqual({
      ...snapshot,
      falsePositiveRate: null,
    });
    expect(JSON.stringify(parsed)).not.toContain("RAW_CSV_SHOULD_NOT_LEAK");
  });
});
