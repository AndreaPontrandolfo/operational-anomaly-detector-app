import { describe, expect, test } from "vitest";
import { preserveTriageAcrossRerun } from "./preserveTriageAcrossRerun";
import type { Anomaly, TriageEntry } from "./schemas";

const buildAnomaly = (id: string, fingerprint: string): Anomaly => {
  return {
    accountId: "ACC-1001",
    eventIds: ["EVT-1"],
    evidenceRows: [],
    fingerprint,
    id,
    measuredValue: 2,
    metadata: {},
    rowNumbers: [2],
    rule: "DUPLICATE_TRANSACTION",
    severity: "medium",
    summary: "Duplicate event.",
    thresholdValue: 2,
    timestampEnd: "2026-03-01T00:00:00.000Z",
    timestampStart: "2026-03-01T00:00:00.000Z",
    title: "Duplicate transaction",
    unit: "rows",
  };
};

describe("preserveTriageAcrossRerun", () => {
  test("keeps triage on the shifted id when the fingerprint survives", () => {
    const disappeared = buildAnomaly("ANM-001", "fp-gone");
    const shifted = buildAnomaly("ANM-002", "fp-kept");
    const retainedNote = "Looks like a replay, not fraud.";
    const previousTriage: Record<string, TriageEntry> = {
      "ANM-001": {
        note: "This one went away.",
        status: "confirmed",
        updatedAt: "2026-03-01T00:00:00.000Z",
      },
      "ANM-002": {
        note: retainedNote,
        status: "false_positive",
        updatedAt: "2026-03-02T00:00:00.000Z",
      },
    };
    const nextAnomaly = buildAnomaly("ANM-001", "fp-kept");

    const nextTriage = preserveTriageAcrossRerun(
      previousTriage,
      [disappeared, shifted],
      [nextAnomaly],
    );

    expect(nextTriage).toStrictEqual({
      "ANM-001": {
        note: retainedNote,
        status: "false_positive",
        updatedAt: "2026-03-02T00:00:00.000Z",
      },
    });
  });
});
