import { describe, expect, test } from "vitest";
import { computeFalsePositiveRate } from "./computeFalsePositiveRate";
import type { Anomaly, TriageEntry, TriageStatus } from "./schemas";

const buildAnomaly = (id: string): Anomaly => {
  return {
    accountId: "ACC-1001",
    eventIds: ["EVT-1"],
    evidenceRows: [],
    fingerprint: `fp-${id}`,
    id,
    measuredValue: 1,
    metadata: {},
    rowNumbers: [2],
    rule: "ABNORMAL_TRANSACTION",
    severity: "high",
    summary: "Amount exceeded the hard cap.",
    thresholdValue: 10_000,
    timestampEnd: "2026-03-01T00:00:00.000Z",
    timestampStart: "2026-03-01T00:00:00.000Z",
    title: "Abnormal transaction",
    unit: "USD",
  };
};

const entry = (status: TriageStatus): TriageEntry => {
  return {
    note: "",
    status,
    updatedAt: "2026-03-01T00:00:00.000Z",
  };
};

describe("computeFalsePositiveRate", () => {
  test("returns null when nothing is confirmed or marked false positive", () => {
    const anomalies = [buildAnomaly("ANM-001"), buildAnomaly("ANM-002")];

    expect(computeFalsePositiveRate({}, anomalies)).toBeNull();
    expect(
      computeFalsePositiveRate(
        {
          "ANM-001": entry("unreviewed"),
          "ANM-002": entry("under_scrutiny"),
        },
        anomalies,
      ),
    ).toBeNull();
    expect(
      computeFalsePositiveRate(
        {
          "ANM-001": entry("under_scrutiny"),
          "ANM-002": entry("under_scrutiny"),
        },
        anomalies,
      ),
    ).toBeNull();
  });

  test("returns 0.25 for 3 confirmed and 1 false positive, ignoring orphans", () => {
    const anomalies = [
      buildAnomaly("ANM-001"),
      buildAnomaly("ANM-002"),
      buildAnomaly("ANM-003"),
      buildAnomaly("ANM-004"),
    ];

    const rate = computeFalsePositiveRate(
      {
        "ANM-001": entry("confirmed"),
        "ANM-002": entry("confirmed"),
        "ANM-003": entry("confirmed"),
        "ANM-004": entry("false_positive"),
        "ANM-999": entry("false_positive"),
      },
      anomalies,
    );

    expect(rate).toBe(0.25);
  });
});
