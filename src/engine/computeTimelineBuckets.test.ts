import { describe, expect, test } from "vitest";
import { computeTimelineBuckets } from "./computeTimelineBuckets";
import type { Anomaly, ParsedTransaction } from "./schemas";

const FIVE_MINUTES_MS = 5 * 60 * 1000;
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const buildTransaction = (
  lineNumber: number,
  timestampMs: number,
): ParsedTransaction => {
  return {
    accountId: "ACC-1001",
    amount: 25,
    currency: "USD",
    eventId: `EVT-${String(lineNumber)}`,
    lineNumber,
    raw: { event_id: `EVT-${String(lineNumber)}` },
    status: "completed",
    timestamp: new Date(timestampMs).toISOString(),
    timestampMs,
  };
};

const buildAnomaly = (rowNumbers: number[]): Anomaly => {
  return {
    accountId: "ACC-1001",
    eventIds: rowNumbers.map((rowNumber) => `EVT-${String(rowNumber)}`),
    evidenceRows: [],
    fingerprint: "fp",
    id: "ANM-001",
    measuredValue: rowNumbers.length,
    metadata: {},
    rowNumbers,
    rule: "TOO_MANY_EVENTS",
    severity: "high",
    summary: "Burst.",
    thresholdValue: 5,
    timestampEnd: "2026-04-01T00:00:00.000Z",
    timestampStart: "2026-04-01T00:00:00.000Z",
    title: "Too many events",
    unit: "events",
  };
};

interface BucketTimestamp {
  timestampIso: string;
}

const adjacentBucketWidth = (buckets: readonly BucketTimestamp[]): number => {
  const first = buckets[0];
  const second = buckets[1];

  if (first === undefined || second === undefined) {
    throw new Error("Expected at least two timeline buckets.");
  }

  return Date.parse(second.timestampIso) - Date.parse(first.timestampIso);
};

describe("computeTimelineBuckets", () => {
  test("returns an empty list when there are no transactions", () => {
    expect(computeTimelineBuckets([], [buildAnomaly([2])])).toStrictEqual([]);
  });

  test("uses 5 minute buckets and counts each anomalous row once within 2 hours", () => {
    const start =
      Math.floor(Date.parse("2026-04-01T12:00:00.000Z") / FIVE_MINUTES_MS) *
      FIVE_MINUTES_MS;
    const transactions = [
      buildTransaction(2, start),
      buildTransaction(3, start + 60_000),
      buildTransaction(4, start + FIVE_MINUTES_MS),
      buildTransaction(5, start + FIVE_MINUTES_MS + 1000),
    ];
    const anomalies = [buildAnomaly([2, 4]), buildAnomaly([2])];

    const buckets = computeTimelineBuckets(transactions, anomalies);

    expect(buckets).toStrictEqual([
      {
        anomalousEvents: 1,
        label: new Date(start).toISOString(),
        timestampIso: new Date(start).toISOString(),
        transactions: 2,
      },
      {
        anomalousEvents: 1,
        label: new Date(start + FIVE_MINUTES_MS).toISOString(),
        timestampIso: new Date(start + FIVE_MINUTES_MS).toISOString(),
        transactions: 2,
      },
    ]);
  });

  test("keeps 5 minute buckets on a span of exactly 2 hours", () => {
    const start = Date.parse("2026-05-01T00:00:00.000Z");
    const transactions = [
      buildTransaction(2, start),
      buildTransaction(3, start + 2 * HOUR_MS),
    ];

    const buckets = computeTimelineBuckets(transactions, []);

    expect(buckets).toHaveLength((2 * HOUR_MS) / FIVE_MINUTES_MS + 1);
    expect(adjacentBucketWidth(buckets)).toBe(FIVE_MINUTES_MS);
    expect(
      buckets.every((bucket) => bucket.anomalousEvents === 0),
    ).toBeTruthy();
  });

  test("switches to 15 minute buckets once the span exceeds 2 hours", () => {
    const start = Date.parse("2026-05-02T00:00:00.000Z");
    const transactions = [
      buildTransaction(2, start),
      buildTransaction(3, start + 2 * HOUR_MS + 1),
    ];

    const buckets = computeTimelineBuckets(transactions, []);

    expect(buckets).toHaveLength(9);
    expect(adjacentBucketWidth(buckets)).toBe(FIFTEEN_MINUTES_MS);
  });

  test("uses hourly buckets through a 72 hour span and daily buckets after that", () => {
    const start = Date.parse("2026-05-03T00:00:00.000Z");
    const hourly = computeTimelineBuckets(
      [buildTransaction(2, start), buildTransaction(3, start + 72 * HOUR_MS)],
      [],
    );
    const daily = computeTimelineBuckets(
      [buildTransaction(2, start), buildTransaction(3, start + 5 * DAY_MS)],
      [buildAnomaly([3])],
    );

    expect(adjacentBucketWidth(hourly)).toBe(HOUR_MS);
    expect(hourly).toHaveLength(73);
    expect(daily).toHaveLength(6);
    expect(adjacentBucketWidth(daily)).toBe(DAY_MS);
    expect(daily.map((bucket) => bucket.transactions)).toStrictEqual([
      1, 0, 0, 0, 0, 1,
    ]);
    expect(daily.map((bucket) => bucket.anomalousEvents)).toStrictEqual([
      0, 0, 0, 0, 0, 1,
    ]);
  });
});
