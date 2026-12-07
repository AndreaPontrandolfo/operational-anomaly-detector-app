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
      malformedCount: 1,
      malformedRows: [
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
        data_limitations: ["1 malformed row was excluded before detection."],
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
        status: primaryStatus,
        updatedAt: "2026-03-02T01:00:00.000Z",
      },
      "ANM-999": {
        status: "false_positive",
        updatedAt: "2026-03-02T01:05:00.000Z",
      },
    },
    updatedAt: UPDATED_AT,
  };
};

describe("buildJsonReport", () => {
  test("exports an audited run snapshot with falsePositiveRate", () => {
    const run = buildRun("confirmed");
    const sibling = buildRun("false_positive");
    const parsed: unknown = JSON.parse(buildJsonReport(run));

    expect(parsed).toStrictEqual({
      ...run,
      falsePositiveRate: 0,
    });
    expect(parsed).toStrictEqual({
      ...run,
      falsePositiveRate: computeFalsePositiveRate(run.triage, run.anomalies),
    });

    const falsePositiveParsed: unknown = JSON.parse(buildJsonReport(sibling));

    expect(falsePositiveParsed).toStrictEqual({
      ...run,
      falsePositiveRate: 1,
      triage: sibling.triage,
    });

    const serialized = buildJsonReport(run);

    expect(serialized).toContain('"id": "run-incident-1"');
    expect(serialized).toContain('"name": "Incident Burst"');
    expect(serialized).toContain('"falsePositiveRate": 0');
    expect(serialized).toContain('"malformedCount": 1');
    expect(serialized).toContain('"ANM-001"');
    expect(serialized).toContain('"verifierPassed": true');
    expect(serialized).toContain('"mode": "fallback"');
  });

  test("sets falsePositiveRate to null when nothing is confirmed or false positive", () => {
    const run = buildRun("under_scrutiny");
    const parsed: unknown = JSON.parse(buildJsonReport(run));

    expect(parsed).toStrictEqual({
      ...run,
      falsePositiveRate: null,
    });
  });
});
