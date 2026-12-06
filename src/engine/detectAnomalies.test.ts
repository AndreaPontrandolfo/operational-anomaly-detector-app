import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { computeAnomalyFingerprint } from "./computeAnomalyFingerprint";
import { detectAnomalies } from "./detectAnomalies";
import { generateDeterministicSynthesis } from "./generateDeterministicSynthesis";
import { parseTransactionsCsv } from "./parseTransactionsCsv";
import {
  type Anomaly,
  AnomalySchema,
  DEFAULT_THRESHOLDS,
  type ParsedTransaction,
  type TransactionStatus,
} from "./schemas";
import { verifySynthesis } from "./verifySynthesis";

const MAD_SCALE = 1.4826;
const MINUTE_MS = 60_000;

interface TransactionInput {
  accountId?: string;
  amount?: number;
  currency?: string;
  eventId: string;
  lineNumber: number;
  status?: TransactionStatus;
  timestamp: string;
}

const buildTransaction = ({
  accountId = "ACC-1001",
  amount = 25,
  currency = "USD",
  eventId,
  lineNumber,
  status = "completed",
  timestamp,
}: TransactionInput): ParsedTransaction => {
  return {
    accountId,
    amount,
    currency,
    eventId,
    lineNumber,
    raw: {
      account_id: accountId,
      amount: String(amount),
      currency,
      event_id: eventId,
      status,
      timestamp,
    },
    status,
    timestamp,
    timestampMs: Date.parse(timestamp),
  };
};

const atMinute = (minute: number): string => {
  return new Date(
    Date.parse("2026-03-01T10:00:00.000Z") + minute * MINUTE_MS,
  ).toISOString();
};

const repeatTransactions = (
  length: number,
  build: (index: number) => ParsedTransaction,
): ParsedTransaction[] => {
  const transactions: ParsedTransaction[] = [];

  for (let index = 0; index < length; index = index + 1) {
    transactions.push(build(index));
  }

  return transactions;
};

const expectValidAnomalies = (anomalies: readonly Anomaly[]): void => {
  for (const anomaly of anomalies) {
    expect(AnomalySchema.parse(anomaly)).toStrictEqual(anomaly);
  }
};

const readSample = (fileName: string): string => {
  return readFileSync(
    new URL(`../../samples/${fileName}`, import.meta.url),
    "utf8",
  );
};

describe("detectAnomalies", () => {
  test("groups identical event ids into one duplicate anomaly", () => {
    const transactions = [
      buildTransaction({
        amount: 10,
        eventId: "EVT-DUP",
        lineNumber: 4,
        timestamp: atMinute(0),
      }),
      buildTransaction({
        amount: 11,
        eventId: "EVT-DUP",
        lineNumber: 2,
        timestamp: atMinute(30),
      }),
      buildTransaction({
        amount: 12,
        eventId: "EVT-DUP",
        lineNumber: 9,
        timestamp: atMinute(90),
      }),
    ];

    const anomalies = detectAnomalies(transactions);
    const duplicate = anomalies.find(
      (anomaly) => anomaly.rule === "DUPLICATE_TRANSACTION",
    );

    expect(anomalies).toHaveLength(1);
    expect(duplicate?.rowNumbers).toStrictEqual([2, 4, 9]);
    expect(duplicate?.eventIds).toStrictEqual([
      "EVT-DUP",
      "EVT-DUP",
      "EVT-DUP",
    ]);
    expect(duplicate?.measuredValue).toBe(3);
    expect(duplicate?.thresholdValue).toBe(2);
    expect(duplicate?.evidenceRows).toHaveLength(3);
    expect(duplicate?.fingerprint).toBe(
      computeAnomalyFingerprint({
        accountId: "ACC-1001",
        primaryKey: "id:EVT-DUP",
        rule: "DUPLICATE_TRANSACTION",
      }),
    );
    expectValidAnomalies(anomalies);
  });

  test("emits only the exact-id anomaly when the same event is replayed within 60 seconds", () => {
    const transactions = [
      buildTransaction({
        amount: 42.5,
        eventId: "EVT-REPLAY",
        lineNumber: 2,
        timestamp: "2026-03-01T12:00:00.000Z",
      }),
      buildTransaction({
        amount: 42.5,
        eventId: "EVT-REPLAY",
        lineNumber: 3,
        timestamp: "2026-03-01T12:00:20.000Z",
      }),
      buildTransaction({
        amount: 42.5,
        eventId: "EVT-REPLAY",
        lineNumber: 4,
        timestamp: "2026-03-01T12:00:40.000Z",
      }),
    ];

    const anomalies = detectAnomalies(transactions);

    expect(anomalies).toHaveLength(1);
    expect(anomalies[0]).toMatchObject({
      eventIds: ["EVT-REPLAY", "EVT-REPLAY", "EVT-REPLAY"],
      fingerprint: computeAnomalyFingerprint({
        accountId: "ACC-1001",
        primaryKey: "id:EVT-REPLAY",
        rule: "DUPLICATE_TRANSACTION",
      }),
      rowNumbers: [2, 3, 4],
      rule: "DUPLICATE_TRANSACTION",
    });
  });

  test("caps evidence rows at 20 while keeping every duplicate line number", () => {
    const transactions = repeatTransactions(21, (index) => {
      return buildTransaction({
        eventId: "EVT-MANY",
        lineNumber: index + 2,
        timestamp: atMinute(index * 3),
      });
    });

    const anomalies = detectAnomalies(transactions);

    expect(anomalies).toHaveLength(1);
    expect(anomalies[0]?.rowNumbers).toHaveLength(21);
    expect(anomalies[0]?.evidenceRows).toHaveLength(20);
    expect(anomalies[0]?.evidenceRows[0]?.lineNumber).toBe(2);
  });

  test("flags same account, amount, and currency 30 seconds apart and ignores 90 seconds", () => {
    const near = [
      buildTransaction({
        amount: 42.5,
        eventId: "EVT-NEAR-1",
        lineNumber: 5,
        timestamp: "2026-03-01T12:00:00.000Z",
      }),
      buildTransaction({
        amount: 42.5,
        eventId: "EVT-NEAR-2",
        lineNumber: 6,
        timestamp: "2026-03-01T12:00:30.000Z",
      }),
    ];
    const far = [
      buildTransaction({
        amount: 42.5,
        eventId: "EVT-FAR-1",
        lineNumber: 5,
        timestamp: "2026-03-01T12:00:00.000Z",
      }),
      buildTransaction({
        amount: 42.5,
        eventId: "EVT-FAR-2",
        lineNumber: 6,
        timestamp: "2026-03-01T12:01:30.000Z",
      }),
    ];
    const onBoundary = [
      buildTransaction({
        amount: 42.5,
        eventId: "EVT-EDGE-1",
        lineNumber: 8,
        timestamp: "2026-03-01T12:00:00.000Z",
      }),
      buildTransaction({
        amount: 42.5,
        eventId: "EVT-EDGE-2",
        lineNumber: 3,
        timestamp: "2026-03-01T12:01:00.000Z",
      }),
    ];

    const nearAnomalies = detectAnomalies(near);
    const farAnomalies = detectAnomalies(far);
    const boundaryAnomalies = detectAnomalies(onBoundary);

    expect(nearAnomalies).toHaveLength(1);
    expect(nearAnomalies[0]?.rowNumbers).toStrictEqual([5, 6]);
    expect(nearAnomalies[0]?.fingerprint).toBe(
      computeAnomalyFingerprint({
        accountId: "ACC-1001",
        primaryKey: "near:USD:42.5:5",
        rule: "DUPLICATE_TRANSACTION",
      }),
    );
    expect(farAnomalies).toHaveLength(0);
    expect(boundaryAnomalies).toHaveLength(1);
    expect(boundaryAnomalies[0]?.fingerprint).toBe(
      computeAnomalyFingerprint({
        accountId: "ACC-1001",
        primaryKey: "near:USD:42.5:8",
        rule: "DUPLICATE_TRANSACTION",
      }),
    );
  });

  test("flags a EUR amount above the MAD bound once 10 rows exist", () => {
    const amounts = [10, 12, 14, 16, 18, 20, 22, 24, 26, 200];
    const upperBound = 19 + DEFAULT_THRESHOLDS.madMultiplier * MAD_SCALE * 5;
    const transactions = [
      buildTransaction({
        accountId: "ACC-1002",
        amount: 500,
        currency: "USD",
        eventId: "EVT-USD",
        lineNumber: 2,
        timestamp: atMinute(0),
      }),
      ...amounts.map((amount, index) => {
        return buildTransaction({
          amount,
          currency: "EUR",
          eventId: `EVT-EUR-${String(index)}`,
          lineNumber: index + 3,
          timestamp: atMinute((index + 1) * 3),
        });
      }),
    ];

    const anomalies = detectAnomalies(transactions);

    expect(anomalies).toHaveLength(1);
    expect(anomalies[0]).toMatchObject({
      accountId: "ACC-1001",
      eventIds: ["EVT-EUR-9"],
      fingerprint: computeAnomalyFingerprint({
        accountId: "ACC-1001",
        primaryKey: "row:12:EVT-EUR-9",
        rule: "ABNORMAL_TRANSACTION",
      }),
      measuredValue: 200,
      rowNumbers: [12],
      rule: "ABNORMAL_TRANSACTION",
      severity: "medium",
      unit: "EUR",
    });
    expect(anomalies[0]?.thresholdValue).toBeCloseTo(upperBound, 6);
    expectValidAnomalies(anomalies);
  });

  test("skips the MAD check below the sample size and still applies the hard cap", () => {
    const amounts = [10, 12, 14, 16, 18, 20, 22, 500, 12_000];
    const transactions = amounts.map((amount, index) => {
      return buildTransaction({
        amount,
        currency: "EUR",
        eventId: `EVT-SMALL-${String(index)}`,
        lineNumber: index + 2,
        timestamp: atMinute(index * 3),
      });
    });

    const anomalies = detectAnomalies(transactions);

    expect(anomalies).toHaveLength(1);
    expect(anomalies[0]).toMatchObject({
      measuredValue: 12_000,
      rowNumbers: [10],
      rule: "ABNORMAL_TRANSACTION",
      severity: "high",
      thresholdValue: DEFAULT_THRESHOLDS.abnormalHardCap,
      unit: "EUR",
    });
  });

  test("skips the MAD check when MAD is 0 and still applies the hard cap", () => {
    const uniform = repeatTransactions(12, (index) => {
      return buildTransaction({
        amount: 40,
        eventId: `EVT-FLAT-${String(index)}`,
        lineNumber: index + 2,
        timestamp: atMinute(index * 3),
      });
    });
    const overCap = repeatTransactions(10, (index) => {
      return buildTransaction({
        amount: 15_000,
        eventId: `EVT-CAP-${String(index)}`,
        lineNumber: index + 2,
        timestamp: atMinute(index * 3),
      });
    });

    expect(detectAnomalies(uniform)).toHaveLength(0);
    const anomalies = detectAnomalies(overCap);

    expect(anomalies).toHaveLength(10);
    expect(
      anomalies.every((anomaly) => {
        return (
          anomaly.rule === "ABNORMAL_TRANSACTION" &&
          anomaly.thresholdValue === DEFAULT_THRESHOLDS.abnormalHardCap &&
          anomaly.measuredValue === 15_000 &&
          anomaly.severity === "high"
        );
      }),
    ).toBeTruthy();
  });

  test("merges 8 events in 4 minutes into one too-many-events anomaly", () => {
    const transactions = repeatTransactions(8, (index) => {
      return buildTransaction({
        accountId: "ACC-1004",
        amount: 20 + index,
        eventId: `EVT-BURST-${String(index)}`,
        lineNumber: index + 2,
        timestamp: new Date(
          Date.parse("2026-03-04T08:00:00.000Z") + index * 30_000,
        ).toISOString(),
      });
    });
    const belowMax = transactions.slice(0, 5);

    const anomalies = detectAnomalies(transactions, {
      ...DEFAULT_THRESHOLDS,
      eventWindowMinutes: 10,
      maxEventsInWindow: 5,
    });

    expect(detectAnomalies(belowMax)).toHaveLength(0);
    expect(anomalies).toHaveLength(1);
    expect(anomalies[0]).toMatchObject({
      accountId: "ACC-1004",
      id: "ANM-001",
      measuredValue: 8,
      rowNumbers: [2, 3, 4, 5, 6, 7, 8, 9],
      rule: "TOO_MANY_EVENTS",
      thresholdValue: 5,
      unit: "events",
    });
    expect(anomalies[0]?.fingerprint).toBe(
      computeAnomalyFingerprint({
        accountId: "ACC-1004",
        primaryKey: "burst:2026-03-04T08:00:00.000Z",
        rule: "TOO_MANY_EVENTS",
      }),
    );
    expect(anomalies[0]?.evidenceRows).toHaveLength(8);
  });

  test("ignores isolated failures and merges a failure burst with a later completion", () => {
    const isolated = [
      buildTransaction({
        eventId: "EVT-FAIL-ONCE",
        lineNumber: 2,
        status: "failed",
        timestamp: atMinute(0),
      }),
      buildTransaction({
        eventId: "EVT-OK",
        lineNumber: 3,
        timestamp: atMinute(20),
      }),
    ];
    const twoFailures = [0, 1].map((index) => {
      return buildTransaction({
        amount: 30 + index,
        eventId: `EVT-TWO-${String(index)}`,
        lineNumber: index + 2,
        status: "failed",
        timestamp: atMinute(index),
      });
    });
    const threeFailures = [0, 1, 2].map((index) => {
      return buildTransaction({
        amount: 30 + index,
        eventId: `EVT-THREE-${String(index)}`,
        lineNumber: index + 2,
        status: "failed",
        timestamp: atMinute(index),
      });
    });
    const burstStart = "2026-03-05T09:00:00.000Z";
    const failures = repeatTransactions(8, (index) => {
      return buildTransaction({
        accountId: "ACC-1008",
        amount: 31 + index,
        eventId: `EVT-FAIL-${String(index)}`,
        lineNumber: index + 2,
        status: "failed",
        timestamp: new Date(
          Date.parse(burstStart) + index * 30_000,
        ).toISOString(),
      });
    });
    const completion = buildTransaction({
      accountId: "ACC-1008",
      amount: 90,
      eventId: "EVT-DONE",
      lineNumber: 20,
      status: "completed",
      timestamp: new Date(Date.parse(burstStart) + 6 * MINUTE_MS).toISOString(),
    });

    const burst = detectAnomalies([...failures, completion]);
    const repeated = burst.find(
      (anomaly) => anomaly.rule === "REPEATED_FAILURES",
    );
    const tooMany = burst.find((anomaly) => anomaly.rule === "TOO_MANY_EVENTS");
    const three = detectAnomalies(threeFailures);

    expect(detectAnomalies(isolated)).toHaveLength(0);
    expect(detectAnomalies(twoFailures)).toHaveLength(0);
    expect(three).toHaveLength(1);
    expect(three[0]?.metadata).toStrictEqual({ followedByCompletion: false });
    expect(burst).toHaveLength(2);
    expect(repeated).toMatchObject({
      accountId: "ACC-1008",
      measuredValue: 8,
      metadata: { followedByCompletion: true },
      rowNumbers: [2, 3, 4, 5, 6, 7, 8, 9],
      rule: "REPEATED_FAILURES",
      thresholdValue: DEFAULT_THRESHOLDS.minFailuresInWindow,
      unit: "failures",
    });
    expect(repeated?.fingerprint).toBe(
      computeAnomalyFingerprint({
        accountId: "ACC-1008",
        primaryKey: `burst:${burstStart}`,
        rule: "REPEATED_FAILURES",
      }),
    );
    expect(tooMany).toMatchObject({
      measuredValue: 9,
      rowNumbers: [2, 3, 4, 5, 6, 7, 8, 9, 20],
      rule: "TOO_MANY_EVENTS",
    });
    expect(burst.map((anomaly) => anomaly.id)).toStrictEqual([
      "ANM-001",
      "ANM-002",
    ]);
    expectValidAnomalies(burst);
  });

  test("sorts high severity ahead of an earlier medium anomaly and assigns sequential ids", () => {
    const transactions = [
      buildTransaction({
        amount: 10,
        eventId: "EVT-SAME",
        lineNumber: 2,
        timestamp: atMinute(0),
      }),
      buildTransaction({
        amount: 11,
        eventId: "EVT-SAME",
        lineNumber: 3,
        timestamp: atMinute(40),
      }),
      buildTransaction({
        accountId: "ACC-1009",
        amount: 18_000,
        eventId: "EVT-BIG",
        lineNumber: 4,
        timestamp: atMinute(80),
      }),
    ];

    const anomalies = detectAnomalies(transactions);

    expect(anomalies.map((anomaly) => anomaly.rule)).toStrictEqual([
      "ABNORMAL_TRANSACTION",
      "DUPLICATE_TRANSACTION",
    ]);
    expect(anomalies.map((anomaly) => anomaly.id)).toStrictEqual([
      "ANM-001",
      "ANM-002",
    ]);
    expect(anomalies.map((anomaly) => anomaly.severity)).toStrictEqual([
      "high",
      "medium",
    ]);
  });

  test("clean_baseline.csv yields no anomalies", () => {
    const parsed = parseTransactionsCsv(readSample("clean_baseline.csv"));

    expect(parsed.dataQuality.validRows).toBeGreaterThanOrEqual(70);
    expect(parsed.dataQuality.quarantinedCount).toBe(0);
    expect(detectAnomalies(parsed.transactions)).toHaveLength(0);
  });

  test("incident_burst.csv triggers all four rules", () => {
    const parsed = parseTransactionsCsv(readSample("incident_burst.csv"));
    const rules = new Set(
      detectAnomalies(parsed.transactions).map((anomaly) => anomaly.rule),
    );

    expect(parsed.dataQuality.quarantinedCount).toBe(0);
    expect(rules).toStrictEqual(
      new Set([
        "DUPLICATE_TRANSACTION",
        "ABNORMAL_TRANSACTION",
        "TOO_MANY_EVENTS",
        "REPEATED_FAILURES",
      ]),
    );
  });

  test("corrupted_feed.csv quarantines malformed rows and still flags anomalies", () => {
    const parsed = parseTransactionsCsv(readSample("corrupted_feed.csv"));

    expect(parsed.dataQuality.quarantinedCount).toBeGreaterThanOrEqual(5);
    expect(detectAnomalies(parsed.transactions).length).toBeGreaterThanOrEqual(
      2,
    );
  });

  test("bundled samples pass parse, detection, synthesis, and verification", () => {
    const sampleFiles = [
      "clean_baseline.csv",
      "corrupted_feed.csv",
      "incident_burst.csv",
    ] as const;

    for (const fileName of sampleFiles) {
      const parsed = parseTransactionsCsv(readSample(fileName));
      const anomalies = detectAnomalies(parsed.transactions);
      const context = {
        anomalies,
        dataQuality: parsed.dataQuality,
        runName: fileName,
        thresholds: DEFAULT_THRESHOLDS,
      };
      const result = verifySynthesis(
        generateDeterministicSynthesis(context),
        context,
      );

      expect(result.passed).toBeTruthy();
      expect(result.violations).toHaveLength(0);
    }
  });
});
