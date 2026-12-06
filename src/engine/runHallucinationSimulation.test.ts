import { describe, expect, test } from "vitest";
import { runHallucinationSimulation } from "./runHallucinationSimulation";
import {
  type Anomaly,
  type DataQualityReport,
  DEFAULT_THRESHOLDS,
  type RuleId,
} from "./schemas";
import { type SynthesisContext, verifySynthesis } from "./verifySynthesis";

const reasons = (
  first: string,
  ...rest: readonly string[]
): [string, ...string[]] => {
  return [first, ...rest];
};

interface DataQualityCounts {
  quarantinedCount: number;
  totalRows: number;
  validRows: number;
}

const buildDataQuality = (input: DataQualityCounts): DataQualityReport => {
  return {
    detectedHeaders: [
      "event_id",
      "timestamp",
      "account_id",
      "amount",
      "currency",
      "status",
    ],
    issueCountsByReason:
      input.quarantinedCount === 0
        ? {}
        : { invalid_timestamp: input.quarantinedCount },
    mappedAliases: {},
    quarantinedCount: input.quarantinedCount,
    quarantinedRows:
      input.quarantinedCount === 0
        ? []
        : [
            {
              lineNumber: 2,
              raw: {
                amount: "bad",
                event_id: "EVT-1",
              },
              reasons: reasons("invalid_timestamp"),
            },
          ],
    totalRows: input.totalRows,
    validRows: input.validRows,
  };
};

interface AnomalySeed {
  id: string;
  measuredValue: number;
  rule: RuleId;
}

const buildAnomaly = (input: AnomalySeed): Anomaly => {
  return {
    accountId: "ACC-1004",
    eventIds: ["EVT-2041", "EVT-2042"],
    evidenceRows: [
      {
        accountId: "ACC-1004",
        amount: input.measuredValue,
        currency: "USD",
        eventId: "EVT-2041",
        lineNumber: 4,
        status: "failed",
        timestamp: "2026-05-01T08:30:00.000Z",
      },
    ],
    fingerprint: `fp-${input.id}`,
    id: input.id,
    measuredValue: input.measuredValue,
    metadata: {},
    rowNumbers: [4, 5],
    rule: input.rule,
    severity: "high",
    summary: "Measured value crossed the configured threshold.",
    thresholdValue: 3,
    timestampEnd: "2026-05-01T08:30:00.000Z",
    timestampStart: "2026-05-01T08:30:00.000Z",
    title: input.rule,
    unit: "events",
  };
};

const incidentContext = (): SynthesisContext => {
  return {
    anomalies: [
      buildAnomaly({
        id: "ANM-001",
        measuredValue: 2,
        rule: "DUPLICATE_TRANSACTION",
      }),
      buildAnomaly({
        id: "ANM-002",
        measuredValue: 15_200,
        rule: "ABNORMAL_TRANSACTION",
      }),
      buildAnomaly({
        id: "ANM-003",
        measuredValue: 8,
        rule: "TOO_MANY_EVENTS",
      }),
      buildAnomaly({
        id: "ANM-004",
        measuredValue: 4,
        rule: "REPEATED_FAILURES",
      }),
    ],
    dataQuality: buildDataQuality({
      quarantinedCount: 5,
      totalRows: 48,
      validRows: 43,
    }),
    runName: "Incident burst",
    thresholds: DEFAULT_THRESHOLDS,
  };
};

const zeroAnomalyContext = (): SynthesisContext => {
  return {
    anomalies: [],
    dataQuality: buildDataQuality({
      quarantinedCount: 0,
      totalRows: 16,
      validRows: 16,
    }),
    runName: "Clean baseline",
    thresholds: DEFAULT_THRESHOLDS,
  };
};

const expectCaughtHallucination = (context: SynthesisContext): void => {
  const untouched = structuredClone(context);
  const result = runHallucinationSimulation(context);
  const codes = new Set(result.caughtViolations.map((item) => item.code));
  const fallback = verifySynthesis(result.fallbackContent, context);

  expect(context).toStrictEqual(untouched);
  expect(codes.has("UNKNOWN_ANOMALY_ID")).toBeTruthy();
  expect(codes.has("UNGROUNDED_NUMBER")).toBeTruthy();
  expect(codes.has("CAUSAL_LANGUAGE_IN_FACT")).toBeTruthy();
  expect(JSON.stringify(result.simulatedPayload)).toContain("ANM-999");
  expect(JSON.stringify(result.simulatedPayload)).toContain("947");
  expect(JSON.stringify(result.simulatedPayload)).toContain(
    "likely caused by a fraudulent attack",
  );
  expect(JSON.stringify(result.fallbackContent)).not.toContain("ANM-999");
  expect(JSON.stringify(result.fallbackContent)).not.toContain("947");
  expect(result.fallbackVerified).toBeTruthy();
  expect(fallback.violations).toStrictEqual([]);
};

describe("runHallucinationSimulation", () => {
  test("catches a fabricated incident narrative without mutating the context", () => {
    const context = incidentContext();

    expectCaughtHallucination(context);
    expect(
      runHallucinationSimulation(context).caughtViolations.some(
        (item) => item.code === "MISSING_DATA_LIMITATION",
      ),
    ).toBeTruthy();
  });

  test("catches a fabricated zero-anomaly narrative without requiring anomaly citations", () => {
    const context = zeroAnomalyContext();
    const result = runHallucinationSimulation(context);

    expectCaughtHallucination(context);
    expect(
      result.caughtViolations.some(
        (item) => item.code === "MISSING_DATA_LIMITATION",
      ),
    ).toBeFalsy();
    expect(
      result.caughtViolations.some(
        (item) => item.code === "MISSING_ANOMALY_CITATION",
      ),
    ).toBeFalsy();
    expect(
      result.fallbackContent.measured_facts.every(
        (fact) => fact.anomaly_ids.length === 0,
      ),
    ).toBeTruthy();
  });
});
