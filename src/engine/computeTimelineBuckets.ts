import type { Anomaly, ParsedTransaction, TimelineBucket } from "./schemas";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const FIVE_MINUTES_MS = 5 * MINUTE_MS;
const FIFTEEN_MINUTES_MS = 15 * MINUTE_MS;
const TWO_HOURS_MS = 2 * HOUR_MS;
const TWELVE_HOURS_MS = 12 * HOUR_MS;
const SEVENTY_TWO_HOURS_MS = 72 * HOUR_MS;

interface BucketCount {
  anomalousLines: Set<number>;
  transactions: number;
}

const selectBucketWidth = (spanMs: number): number => {
  if (spanMs <= TWO_HOURS_MS) {
    return FIVE_MINUTES_MS;
  }

  if (spanMs <= TWELVE_HOURS_MS) {
    return FIFTEEN_MINUTES_MS;
  }

  if (spanMs <= SEVENTY_TWO_HOURS_MS) {
    return HOUR_MS;
  }

  return DAY_MS;
};

const anomalousLineNumbers = (anomalies: readonly Anomaly[]): Set<number> => {
  const lineNumbers = new Set<number>();

  for (const anomaly of anomalies) {
    for (const rowNumber of anomaly.rowNumbers) {
      lineNumbers.add(rowNumber);
    }
  }

  return lineNumbers;
};

const timestampBounds = (
  transactions: readonly ParsedTransaction[],
): { max: number; min: number } | undefined => {
  const first = transactions[0];

  if (first === undefined) {
    return undefined;
  }

  let min = first.timestampMs;
  let max = first.timestampMs;

  for (const transaction of transactions) {
    min = Math.min(min, transaction.timestampMs);
    max = Math.max(max, transaction.timestampMs);
  }

  return { max, min };
};

export const computeTimelineBuckets = (
  transactions: readonly ParsedTransaction[],
  anomalies: readonly Anomaly[],
): TimelineBucket[] => {
  const bounds = timestampBounds(transactions);

  if (bounds === undefined) {
    return [];
  }

  const width = selectBucketWidth(bounds.max - bounds.min);
  const anomalousLines = anomalousLineNumbers(anomalies);
  const counts = new Map<number, BucketCount>();

  for (const transaction of transactions) {
    const bucketStart = Math.floor(transaction.timestampMs / width) * width;
    const current = counts.get(bucketStart) ?? {
      anomalousLines: new Set<number>(),
      transactions: 0,
    };

    current.transactions = current.transactions + 1;

    if (anomalousLines.has(transaction.lineNumber)) {
      current.anomalousLines.add(transaction.lineNumber);
    }

    counts.set(bucketStart, current);
  }

  const buckets: TimelineBucket[] = [];
  const firstBucket = Math.floor(bounds.min / width) * width;
  const lastBucket = Math.floor(bounds.max / width) * width;

  for (
    let cursor = firstBucket;
    cursor <= lastBucket;
    cursor = cursor + width
  ) {
    const current = counts.get(cursor);
    const timestampIso = new Date(cursor).toISOString();

    buckets.push({
      anomalousEvents: current?.anomalousLines.size ?? 0,
      label: timestampIso,
      timestampIso,
      transactions: current?.transactions ?? 0,
    });
  }

  return buckets;
};
