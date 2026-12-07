import { describe, expect, test } from "vitest";
import { generateDeterministicSynthesis } from "./generateDeterministicSynthesis";
import {
  type Anomaly,
  type DataQualityReport,
  DEFAULT_THRESHOLDS,
  type MalformedRow,
  type RuleId,
  type Severity,
} from "./schemas";
import { type SynthesisContext, verifySynthesis } from "./verifySynthesis";

const reasons = (
  first: string,
  ...rest: readonly string[]
): [string, ...string[]] => {
  return [first, ...rest];
};

const headers = [
  "event_id",
  "timestamp",
  "account_id",
  "type",
  "amount",
  "currency",
  "status",
  "country",
] as const;

interface DataQualityInput {
  issueCountsByReason?: DataQualityReport["issueCountsByReason"];
  malformedRows?: readonly MalformedRow[];
  totalRows: number;
  validRows: number;
}

const buildDataQuality = (input: DataQualityInput): DataQualityReport => {
  const malformedRows = [...(input.malformedRows ?? [])];

  return {
    detectedHeaders: [...headers],
    issueCountsByReason: input.issueCountsByReason ?? {},
    mappedAliases: {},
    malformedCount: malformedRows.length,
    malformedRows,
    totalRows: input.totalRows,
    validRows: input.validRows,
  };
};

interface AnomalyInput {
  accountId: string;
  eventIds: readonly string[];
  id: string;
  measuredValue: number;
  metadata?: Anomaly["metadata"];
  rowNumbers: readonly number[];
  rule: RuleId;
  severity: Severity;
  thresholdValue: number;
  timestamp: string;
  unit: string;
}

const buildAnomaly = (input: AnomalyInput): Anomaly => {
  const evidenceRows = input.eventIds.slice(0, 2).map((eventId, index) => {
    const lineNumber = input.rowNumbers[index] ?? input.rowNumbers[0];

    if (lineNumber === undefined) {
      throw new Error("Anomaly fixtures require at least one row number.");
    }

    return {
      accountId: input.accountId,
      amount: input.measuredValue,
      country: "US",
      currency: "USD",
      eventId,
      lineNumber,
      status: "completed" as const,
      timestamp: input.timestamp,
      type: "card",
    };
  });

  return {
    accountId: input.accountId,
    eventIds: [...input.eventIds],
    evidenceRows,
    fingerprint: `fp-${input.id}`,
    id: input.id,
    measuredValue: input.measuredValue,
    metadata: input.metadata ?? {},
    rowNumbers: [...input.rowNumbers],
    rule: input.rule,
    severity: input.severity,
    summary: `${input.rule} crossed its configured threshold.`,
    thresholdValue: input.thresholdValue,
    timestampEnd: input.timestamp,
    timestampStart: input.timestamp,
    title: input.rule,
    unit: input.unit,
  };
};

const cleanBaseline = (): SynthesisContext => {
  return {
    anomalies: [],
    dataQuality: buildDataQuality({ totalRows: 24, validRows: 24 }),
    runName: "Clean baseline",
    thresholds: DEFAULT_THRESHOLDS,
  };
};

const incidentBurst = (): SynthesisContext => {
  const duplicateTimestamp = "2026-04-02T10:15:30.000Z";
  const abnormalTimestamp = "2026-04-02T11:04:12.000Z";
  const burstTimestamp = "2026-04-02T12:20:45.000Z";
  const failureTimestamp = "2026-04-02T13:08:05.000Z";

  return {
    anomalies: [
      buildAnomaly({
        accountId: "ACC-1004",
        eventIds: ["EVT-2041", "EVT-2042"],
        id: "ANM-001",
        measuredValue: 2,
        rowNumbers: [4, 5],
        rule: "DUPLICATE_TRANSACTION",
        severity: "low",
        thresholdValue: DEFAULT_THRESHOLDS.duplicateWindowSeconds,
        timestamp: duplicateTimestamp,
        unit: "events",
      }),
      buildAnomaly({
        accountId: "ACC-1008",
        eventIds: ["EVT-3001"],
        id: "ANM-002",
        measuredValue: 15_200,
        rowNumbers: [12],
        rule: "ABNORMAL_TRANSACTION",
        severity: "high",
        thresholdValue: DEFAULT_THRESHOLDS.abnormalHardCap,
        timestamp: abnormalTimestamp,
        unit: "USD",
      }),
      buildAnomaly({
        accountId: "ACC-2200",
        eventIds: [
          "EVT-4101",
          "EVT-4102",
          "EVT-4103",
          "EVT-4104",
          "EVT-4105",
          "EVT-4106",
          "EVT-4107",
          "EVT-4108",
        ],
        id: "ANM-003",
        measuredValue: 8,
        rowNumbers: [18, 19, 20, 21, 22, 23, 24, 25],
        rule: "TOO_MANY_EVENTS",
        severity: "medium",
        thresholdValue: DEFAULT_THRESHOLDS.maxEventsInWindow,
        timestamp: burstTimestamp,
        unit: "events",
      }),
      buildAnomaly({
        accountId: "ACC-3300",
        eventIds: ["EVT-5101", "EVT-5102", "EVT-5103", "EVT-5104"],
        id: "ANM-004",
        measuredValue: 4,
        metadata: { followedByCompletion: true },
        rowNumbers: [30, 31, 32, 33],
        rule: "REPEATED_FAILURES",
        severity: "high",
        thresholdValue: DEFAULT_THRESHOLDS.minFailuresInWindow,
        timestamp: failureTimestamp,
        unit: "failures",
      }),
    ],
    dataQuality: buildDataQuality({ totalRows: 48, validRows: 48 }),
    runName: "Incident burst",
    thresholds: DEFAULT_THRESHOLDS,
  };
};

const corruptedFeed = (): SynthesisContext => {
  const malformedRows: MalformedRow[] = [
    {
      lineNumber: 6,
      raw: {
        account_id: "ACC-9",
        amount: "12.00",
        currency: "USD",
        event_id: "EVT-9",
        status: "completed",
        timestamp: "yesterday",
      },
      reasons: reasons("invalid_timestamp"),
    },
    {
      lineNumber: 9,
      raw: {
        account_id: "ACC-10",
        amount: "18.00",
        currency: "usd",
        event_id: "EVT-10",
        status: "failed",
        timestamp: "2026-04-03T08:00:00.000Z",
      },
      reasons: reasons("invalid_timestamp", "missing_currency"),
    },
    {
      lineNumber: 14,
      raw: {
        account_id: "ACC-11",
        amount: "nope",
        currency: "EUR",
        event_id: "EVT-11",
        status: "pending",
        timestamp: "2026-04-03T08:05:00.000Z",
      },
      reasons: reasons("missing_currency"),
    },
    {
      lineNumber: 15,
      raw: {
        account_id: "ACC-12",
        amount: "4.50",
        currency: "",
        event_id: "EVT-12",
        status: "reversed",
        timestamp: "not-a-timestamp",
      },
      reasons: reasons("invalid_timestamp"),
    },
  ];

  return {
    anomalies: [
      buildAnomaly({
        accountId: "ACC-4400",
        eventIds: ["EVT-6401", "EVT-6402"],
        id: "ANM-001",
        measuredValue: 2,
        rowNumbers: [3, 4],
        rule: "DUPLICATE_TRANSACTION",
        severity: "low",
        thresholdValue: DEFAULT_THRESHOLDS.duplicateWindowSeconds,
        timestamp: "2026-04-03T09:12:18.000Z",
        unit: "events",
      }),
      buildAnomaly({
        accountId: "ACC-4500",
        eventIds: ["EVT-6501"],
        id: "ANM-002",
        measuredValue: 18_400,
        rowNumbers: [20],
        rule: "ABNORMAL_TRANSACTION",
        severity: "high",
        thresholdValue: DEFAULT_THRESHOLDS.abnormalHardCap,
        timestamp: "2026-04-03T09:40:00.000Z",
        unit: "USD",
      }),
    ],
    dataQuality: buildDataQuality({
      issueCountsByReason: {
        invalid_timestamp: 3,
        missing_currency: 2,
      },
      malformedRows,
      totalRows: 30,
      validRows: 26,
    }),
    runName: "Corrupted feed",
    thresholds: DEFAULT_THRESHOLDS,
  };
};

const expectVerifiedSynthesis = (context: SynthesisContext): void => {
  const content = generateDeterministicSynthesis(context);
  const result = verifySynthesis(content, context);

  expect(result.violations).toStrictEqual([]);
  expect(result.passed).toBeTruthy();
  expect(content.hypotheses.length).toBeGreaterThan(0);
  expect(
    content.data_limitations.some((limitation) => {
      return limitation.includes(
        `${String(context.dataQuality.malformedCount)} malformed rows were excluded`,
      );
    }),
  ).toBeTruthy();

  for (const hypothesis of content.hypotheses) {
    expect(hypothesis.suggested_check.trim().length).toBeGreaterThan(0);

    for (const anomalyId of hypothesis.related_anomaly_ids) {
      expect(context.anomalies.map((anomaly) => anomaly.id)).toContain(
        anomalyId,
      );
    }
  }

  if (context.anomalies.length === 0) {
    expect(
      content.measured_facts.every((fact) => fact.anomaly_ids.length === 0),
    ).toBeTruthy();

    return;
  }

  const anomalyFacts =
    context.dataQuality.malformedCount > 0
      ? content.measured_facts.slice(1)
      : content.measured_facts;

  expect(
    anomalyFacts.every((fact) => fact.anomaly_ids.length > 0),
  ).toBeTruthy();

  for (const anomaly of context.anomalies) {
    expect(
      content.measured_facts.some((fact) =>
        fact.anomaly_ids.includes(anomaly.id),
      ),
    ).toBeTruthy();
  }
};

describe("generateDeterministicSynthesis", () => {
  test("clean baseline fixture has zero anomalies, zero malformed rows, and passes verification", () => {
    const context = cleanBaseline();

    expect(context.anomalies).toHaveLength(0);
    expect(context.dataQuality.malformedCount).toBe(0);
    expectVerifiedSynthesis(context);
  });

  test("incident burst fixture covers all 4 rules with zero malformed rows and passes verification", () => {
    const context = incidentBurst();
    const content = generateDeterministicSynthesis(context);

    expect(context.dataQuality.malformedCount).toBe(0);
    expect(context.anomalies.map((anomaly) => anomaly.rule)).toStrictEqual([
      "DUPLICATE_TRANSACTION",
      "ABNORMAL_TRANSACTION",
      "TOO_MANY_EVENTS",
      "REPEATED_FAILURES",
    ]);
    expectVerifiedSynthesis(context);

    const narrative = JSON.stringify(content);

    expect(narrative).toContain("DUPLICATE_TRANSACTION");
    expect(narrative).toContain("ABNORMAL_TRANSACTION");
    expect(narrative).toContain("TOO_MANY_EVENTS");
    expect(narrative).toContain("REPEATED_FAILURES");
  });

  test("corrupted feed fixture keeps malformed rows and anomalies grounded", () => {
    const context = corruptedFeed();

    const content = generateDeterministicSynthesis(context);

    expect(context.dataQuality.malformedCount).toBe(4);
    expect(context.dataQuality.malformedRows).toHaveLength(4);
    expect(context.anomalies.length).toBeGreaterThan(0);
    expect(
      content.measured_facts.some((fact) =>
        fact.statement.includes("Configured thresholds include"),
      ),
    ).toBeFalsy();
    expect(content.measured_facts[0]).toStrictEqual({
      anomaly_ids: [],
      statement:
        "4 of 30 rows were malformed and excluded (26 valid rows analyzed).",
    });
    expect(content.data_limitations).toContain(
      "Malformed-row reasons: invalid_timestamp (3), missing_currency (2).",
    );
    expect(content.hypotheses).toHaveLength(2);
    expectVerifiedSynthesis(context);
  });

  test("groups deterministic hypotheses by rule instead of repeating per anomaly", () => {
    const context = corruptedFeed();
    const extraDuplicate = buildAnomaly({
      accountId: "ACC-1009",
      eventIds: ["EVT-320", "EVT-321"],
      id: "ANM-003",
      measuredValue: 2,
      rowNumbers: [24, 25],
      rule: "DUPLICATE_TRANSACTION",
      severity: "high",
      thresholdValue: 60,
      timestamp: "2026-03-03T10:01:00.000Z",
      unit: "events",
    });
    const multiContext: SynthesisContext = {
      ...context,
      anomalies: [...context.anomalies, extraDuplicate],
    };

    const content = generateDeterministicSynthesis(multiContext);

    expect(content.measured_facts).toHaveLength(3);
    expect(content.measured_facts[0]?.anomaly_ids).toStrictEqual([]);
    expect(content.measured_facts[1]?.anomaly_ids).toStrictEqual([
      "ANM-001",
      "ANM-003",
    ]);
    expect(content.hypotheses).toHaveLength(2);
    expect(content.hypotheses[0]?.related_anomaly_ids).toStrictEqual([
      "ANM-001",
      "ANM-003",
    ]);
    expectVerifiedSynthesis(multiContext);
  });
});
