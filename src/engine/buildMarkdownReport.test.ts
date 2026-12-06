import { describe, expect, test } from "vitest";
import { buildMarkdownReport } from "./buildMarkdownReport";
import {
  type AnalysisRun,
  DEFAULT_THRESHOLDS,
  type SynthesisAudit,
} from "./schemas";

const CREATED_AT = "2026-03-01T00:00:00.000Z";
const UPDATED_AT = "2026-03-02T00:00:00.000Z";
const GENERATED_AT = "2026-03-02T12:00:00.000Z";

const buildRun = (
  mode: SynthesisAudit["mode"],
  triage: "labeled" | "unreviewed",
  auditExtras: "present" | "absent",
): AnalysisRun => {
  const audit: SynthesisAudit = {
    attempts: 2,
    generatedAt: GENERATED_AT,
    mode,
    provider: mode === "gemini" ? "google" : "demo",
    verifierPassed: true,
    violationsCaught: [
      {
        code: "UNKNOWN_ANOMALY_ID",
        field: "measured_facts[0].anomaly_ids",
        message: "Cited ANM-999, which is not in this run.",
      },
    ],
    ...(auditExtras === "present"
      ? {
          fallbackReason: "Verifier rejected the drafted synthesis.",
          model: "gemini-2.5-flash",
        }
      : {}),
  };

  return {
    anomalies: [
      {
        accountId: "ACC-1004",
        eventIds: ["EVT-2041", "EVT-2042"],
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
        metadata: {},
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
      {
        accountId: "ACC-1008",
        eventIds: ["EVT-3001"],
        evidenceRows: [],
        fingerprint: "fp-ANM-002",
        id: "ANM-002",
        measuredValue: 4,
        metadata: {},
        rowNumbers: [22],
        rule: "REPEATED_FAILURES",
        severity: "medium",
        summary: "Four failed payments landed inside the failure window.",
        thresholdValue: DEFAULT_THRESHOLDS.minFailuresInWindow,
        timestampEnd: "2026-03-01T00:10:00.000Z",
        timestampStart: "2026-03-01T00:05:00.000Z",
        title: "Repeated failures",
        unit: "failures",
      },
    ],
    createdAt: CREATED_AT,
    dataQuality: {
      detectedHeaders: [
        "event_id",
        "timestamp",
        "account_id",
        "amount",
        "currency",
        "status",
      ],
      issueCountsByReason: {
        invalid_status: 2,
        missing_timestamp: 2,
      },
      mappedAliases: {
        account_id: "accountId",
        event_id: "eventId",
      },
      quarantinedCount: 4,
      quarantinedRows: [
        {
          lineNumber: 9,
          raw: { event_id: "EVT-9" },
          reasons: ["missing timestamp"],
        },
        {
          lineNumber: 10,
          raw: { event_id: "EVT-10" },
          reasons: ["invalid status"],
        },
      ],
      totalRows: 80,
      validRows: 76,
    },
    id: "run-incident-1",
    name: "Incident Burst",
    rawCsv: "RAW_CSV_SHOULD_NOT_LEAK\nevent_id,amount\n",
    sampleId: "incident_burst",
    source: "sample",
    synthesis: {
      audit,
      content: {
        data_limitations: [
          "4 rows were quarantined before detection.",
          "Cross-currency amounts are not FX-normalized.",
        ],
        hypotheses: [
          {
            hypothesis:
              "The repeated records are likely the same payment submitted more than once.",
            related_anomaly_ids: ["ANM-001"],
            suggested_check:
              "Compare event ids, amounts, currency, and timestamps on rows 14 and 15.",
          },
        ],
        measured_facts: [
          {
            anomaly_ids: ["ANM-001"],
            statement:
              "ANM-001 measured 2 events on rows 14 and 15 | currency USD.",
          },
        ],
      },
      stale: triage === "labeled",
    },
    thresholds: DEFAULT_THRESHOLDS,
    timelineBuckets: [
      {
        anomalousEvents: 2,
        label: "2026-03-01 00:00",
        timestampIso: CREATED_AT,
        transactions: 6,
      },
    ],
    triage:
      triage === "labeled"
        ? {
            "ANM-001": {
              note: "checked a|b",
              status: "confirmed",
              updatedAt: "2026-03-02T01:00:00.000Z",
            },
            "ANM-002": {
              note: "Retry loop after declines.",
              status: "false_positive",
              updatedAt: "2026-03-02T01:05:00.000Z",
            },
          }
        : {
            "ANM-001": {
              note: "",
              status: "unreviewed",
              updatedAt: "2026-03-02T01:00:00.000Z",
            },
          },
    updatedAt: UPDATED_AT,
  };
};

describe("buildMarkdownReport", () => {
  test("includes the audited incident summary, anomaly lines, and triage", () => {
    const markdown = buildMarkdownReport(
      buildRun("demo", "labeled", "present"),
    );

    expect(markdown).toContain("# Incident Burst");
    expect(markdown).toContain("**Name:** Incident Burst");
    expect(markdown).toContain("**AI mode:** Demo Mode");
    expect(markdown).toContain("**False-positive rate:** 0.5");
    expect(markdown).toContain(
      `| Abnormal hard cap | ${String(DEFAULT_THRESHOLDS.abnormalHardCap)} |`,
    );
    expect(markdown).toContain(
      `| Duplicate window (seconds) | ${String(DEFAULT_THRESHOLDS.duplicateWindowSeconds)} |`,
    );
    expect(markdown).toContain(
      `| Event window (minutes) | ${String(DEFAULT_THRESHOLDS.eventWindowMinutes)} |`,
    );
    expect(markdown).toContain(
      `| Failure window (minutes) | ${String(DEFAULT_THRESHOLDS.failureWindowMinutes)} |`,
    );
    expect(markdown).toContain(
      `| MAD multiplier | ${String(DEFAULT_THRESHOLDS.madMultiplier)} |`,
    );
    expect(markdown).toContain(
      `| Max events in window | ${String(DEFAULT_THRESHOLDS.maxEventsInWindow)} |`,
    );
    expect(markdown).toContain(
      `| Min failures in window | ${String(DEFAULT_THRESHOLDS.minFailuresInWindow)} |`,
    );
    expect(markdown).toContain(
      `| Min sample size | ${String(DEFAULT_THRESHOLDS.minSampleSize)} |`,
    );
    expect(markdown).toContain("**Total rows:** 80");
    expect(markdown).toContain("**Valid rows:** 76");
    expect(markdown).toContain("**Quarantined rows:** 4");
    expect(markdown).toContain(
      "**Detected headers:** event_id, timestamp, account_id, amount, currency, status",
    );
    expect(markdown).toContain(
      "**Mapped aliases:** account_id → accountId; event_id → eventId",
    );
    expect(markdown).toContain(
      "**Issue counts:** invalid_status: 2; missing_timestamp: 2",
    );
    expect(markdown).toContain("- Line 9: missing timestamp");
    expect(markdown).toContain("- Line 10: invalid status");
    expect(markdown).toContain(
      "## Measured Facts (Stale — regenerate required)",
    );
    expect(markdown).toContain(
      "Rule thresholds changed after synthesis generation.",
    );
    expect(markdown).not.toContain("## Measured Facts (Verified)");
    expect(markdown).toContain(
      "ANM-001 measured 2 events on rows 14 and 15 | currency USD.",
    );
    expect(markdown).toContain("## Unverified Hypotheses");
    expect(markdown).toContain(
      "The repeated records are likely the same payment submitted more than once.",
    );
    expect(markdown).toContain("**Related anomalies:** ANM-001");
    expect(markdown).toContain(
      "**Suggested check:** Compare event ids, amounts, currency, and timestamps on rows 14 and 15.",
    );
    expect(markdown).toContain("## Data Limitations");
    expect(markdown).toContain("4 rows were quarantined before detection.");
    expect(markdown).toContain("Cross-currency amounts are not FX-normalized.");
    expect(markdown).toContain("## Anomalies");
    expect(markdown).toContain(
      "| ID | Rule | Severity | Account | CSV lines | Triage | Note |",
    );
    expect(markdown).toContain(
      "| ANM-001 | DUPLICATE_TRANSACTION | high | ACC-1004 | 14, 15 | confirmed | checked a\\|b |",
    );
    expect(markdown).toContain(
      "| ANM-002 | REPEATED_FAILURES | medium | ACC-1008 | 22 | false_positive | Retry loop after declines. |",
    );
    expect(markdown).toContain("## Verifier Audit");
    expect(markdown).toContain("**Provider:** demo");
    expect(markdown).toContain("**Mode:** demo");
    expect(markdown).toContain("**Model:** gemini-2.5-flash");
    expect(markdown).toContain("**Attempts:** 2");
    expect(markdown).toContain("**Verifier passed:** yes");
    expect(markdown).toContain(`**Generated at:** ${GENERATED_AT}`);
    expect(markdown).toContain(
      "**Fallback reason:** Verifier rejected the drafted synthesis.",
    );
    expect(markdown).toContain("**Synthesis stale:** yes");
    expect(markdown).toContain(
      "- UNKNOWN_ANOMALY_ID (measured_facts[0].anomaly_ids): Cited ANM-999, which is not in this run.",
    );
    expect(markdown).not.toContain("RAW_CSV_SHOULD_NOT_LEAK");
    expect(markdown).not.toContain("NaN");
  });

  test("formats a missing false-positive rate as N/A and omits optional audit fields", () => {
    const markdown = buildMarkdownReport(
      buildRun("gemini", "unreviewed", "absent"),
    );

    expect(markdown).toContain("**AI mode:** Gemini Live");
    expect(markdown).toContain("**False-positive rate:** N/A");
    expect(markdown).toContain(
      "| ANM-001 | DUPLICATE_TRANSACTION | high | ACC-1004 | 14, 15 | unreviewed |  |",
    );
    expect(markdown).toContain(
      "| ANM-002 | REPEATED_FAILURES | medium | ACC-1008 | 22 | unreviewed |  |",
    );
    expect(markdown).toContain("**Synthesis stale:** no");
    expect(markdown).toContain("## Measured Facts (Verified)");
    expect(markdown).not.toContain(
      "## Measured Facts (Stale — regenerate required)",
    );
    expect(markdown).not.toContain(
      "Rule thresholds changed after synthesis generation.",
    );
    expect(markdown).not.toContain("**Model:**");
    expect(markdown).not.toContain("**Fallback reason:**");
    expect(markdown).not.toContain("undefined");
    expect(markdown).not.toContain("null");
    expect(markdown).not.toContain("NaN");
  });

  test("labels fallback mode", () => {
    const markdown = buildMarkdownReport(
      buildRun("fallback", "labeled", "present"),
    );

    expect(markdown).toContain("**AI mode:** Fallback Used");
    expect(markdown).toContain("**Mode:** fallback");
  });
});
