import { computeAnomalyFingerprint } from "./computeAnomalyFingerprint";
import {
  type Anomaly,
  DEFAULT_THRESHOLDS,
  type EvidenceRow,
  type ParsedTransaction,
  type RuleId,
  type RuleThresholds,
  type Severity,
} from "./schemas";

const DUPLICATE_ROW_THRESHOLD = 2;
const EVIDENCE_ROW_LIMIT = 20;
const MAD_CONSISTENCY_FACTOR = 1.4826;
const MS_PER_MINUTE = 60_000;
const MS_PER_SECOND = 1000;

const severityRank: Record<Severity, number> = {
  high: 0,
  low: 2,
  medium: 1,
};

interface AnomalyDraft {
  accountId: string;
  eventIds: string[];
  evidenceRows: EvidenceRow[];
  fingerprint: string;
  measuredValue: number;
  metadata: Anomaly["metadata"];
  rowNumbers: number[];
  rule: RuleId;
  severity: Severity;
  summary: string;
  thresholdValue: number;
  timestampEnd: string;
  timestampStart: string;
  title: string;
  unit: string;
}

interface IndexRange {
  end: number;
  start: number;
}

const orderedByLine = (
  rows: readonly ParsedTransaction[],
): ParsedTransaction[] => {
  return rows.toSorted((first, second) => first.lineNumber - second.lineNumber);
};

const orderedByTime = (
  rows: readonly ParsedTransaction[],
): ParsedTransaction[] => {
  return rows.toSorted((first, second) => {
    if (first.timestampMs === second.timestampMs) {
      return first.lineNumber - second.lineNumber;
    }

    return first.timestampMs - second.timestampMs;
  });
};

const groupBy = (
  rows: readonly ParsedTransaction[],
  keyOf: (row: ParsedTransaction) => string,
): Map<string, ParsedTransaction[]> => {
  const groups = new Map<string, ParsedTransaction[]>();

  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key);

    if (group === undefined) {
      groups.set(key, [row]);
    } else {
      group.push(row);
    }
  }

  return groups;
};

const toEvidenceRow = (row: ParsedTransaction): EvidenceRow => {
  return {
    accountId: row.accountId,
    amount: row.amount,
    ...(row.country === undefined ? {} : { country: row.country }),
    currency: row.currency,
    eventId: row.eventId,
    lineNumber: row.lineNumber,
    status: row.status,
    timestamp: row.timestamp,
    ...(row.type === undefined ? {} : { type: row.type }),
  };
};

interface DraftInput {
  measuredValue: number;
  metadata: Anomaly["metadata"];
  primaryKey: string;
  rows: readonly ParsedTransaction[];
  rule: RuleId;
  severity: Severity;
  summary: string;
  thresholdValue: number;
  title: string;
  unit: string;
}

const draftFromRows = ({
  measuredValue,
  metadata,
  primaryKey,
  rows,
  rule,
  severity,
  summary,
  thresholdValue,
  title,
  unit,
}: DraftInput): AnomalyDraft | undefined => {
  const byLine = orderedByLine(rows);
  const byTime = orderedByTime(rows);
  const anchor = byLine[0];
  const earliest = byTime[0];
  const latest = byTime.at(-1);

  if (anchor === undefined) {
    return undefined;
  }

  if (earliest === undefined) {
    return undefined;
  }

  if (latest === undefined) {
    return undefined;
  }

  return {
    accountId: anchor.accountId,
    eventIds: byLine.map((row) => row.eventId),
    evidenceRows: byLine.slice(0, EVIDENCE_ROW_LIMIT).map(toEvidenceRow),
    fingerprint: computeAnomalyFingerprint({
      accountId: anchor.accountId,
      primaryKey,
      rule,
    }),
    measuredValue,
    metadata,
    rowNumbers: byLine.map((row) => row.lineNumber),
    rule,
    severity,
    summary,
    thresholdValue,
    timestampEnd: latest.timestamp,
    timestampStart: earliest.timestamp,
    title,
    unit,
  };
};

const pushDraft = (
  drafts: AnomalyDraft[],
  draft: AnomalyDraft | undefined,
): void => {
  if (draft !== undefined) {
    drafts.push(draft);
  }
};

const median = (values: readonly number[]): number => {
  const sorted = values.toSorted((first, second) => first - second);
  const mid = Math.floor(sorted.length / 2);
  const upper = sorted[mid];

  if (upper === undefined) {
    return 0;
  }

  if (sorted.length % 2 === 1) {
    return upper;
  }

  const lower = sorted[mid - 1];

  if (lower === undefined) {
    return upper;
  }

  return (lower + upper) / 2;
};

const detectExactDuplicates = (
  transactions: readonly ParsedTransaction[],
): AnomalyDraft[] => {
  const drafts: AnomalyDraft[] = [];

  for (const [eventId, rows] of groupBy(transactions, (row) => row.eventId)) {
    if (rows.length < DUPLICATE_ROW_THRESHOLD) {
      continue;
    }

    pushDraft(
      drafts,
      draftFromRows({
        measuredValue: rows.length,
        metadata: {},
        primaryKey: `id:${eventId}`,
        rows,
        rule: "DUPLICATE_TRANSACTION",
        severity: "medium",
        summary: `Event ${eventId} appears on ${String(rows.length)} CSV rows.`,
        thresholdValue: DUPLICATE_ROW_THRESHOLD,
        title: "Duplicate event id",
        unit: "rows",
      }),
    );
  }

  return drafts;
};

const clusterByGap = (
  rows: readonly ParsedTransaction[],
  windowMs: number,
): ParsedTransaction[][] => {
  const clusters: ParsedTransaction[][] = [];
  let current: ParsedTransaction[] = [];

  for (const row of orderedByTime(rows)) {
    const previous = current.at(-1);
    const isWithinWindow =
      previous === undefined ||
      row.timestampMs - previous.timestampMs <= windowMs;

    if (isWithinWindow) {
      current.push(row);
    } else {
      if (current.length >= DUPLICATE_ROW_THRESHOLD) {
        clusters.push(current);
      }

      current = [row];
    }
  }

  if (current.length >= DUPLICATE_ROW_THRESHOLD) {
    clusters.push(current);
  }

  return clusters;
};

const earliestRowPerEvent = (
  rows: readonly ParsedTransaction[],
): ParsedTransaction[] => {
  const earliestByEventId = new Map<string, ParsedTransaction>();

  for (const row of orderedByTime(rows)) {
    if (!earliestByEventId.has(row.eventId)) {
      earliestByEventId.set(row.eventId, row);
    }
  }

  return [...earliestByEventId.values()];
};

const detectNearDuplicates = (
  transactions: readonly ParsedTransaction[],
  thresholds: RuleThresholds,
): AnomalyDraft[] => {
  const drafts: AnomalyDraft[] = [];
  const windowMs = thresholds.duplicateWindowSeconds * MS_PER_SECOND;

  for (const rows of groupBy(
    transactions,
    (row) => `${row.accountId}|${row.currency}|${String(row.amount)}`,
  ).values()) {
    for (const cluster of clusterByGap(earliestRowPerEvent(rows), windowMs)) {
      const earliest = orderedByTime(cluster)[0];

      if (earliest === undefined) {
        continue;
      }

      pushDraft(
        drafts,
        draftFromRows({
          measuredValue: cluster.length,
          metadata: {},
          primaryKey: `near:${earliest.currency}:${String(earliest.amount)}:${String(earliest.lineNumber)}`,
          rows: cluster,
          rule: "DUPLICATE_TRANSACTION",
          severity: "medium",
          summary: `Account ${earliest.accountId} repeated ${String(earliest.amount)} ${earliest.currency} ${String(cluster.length)} times within ${String(thresholds.duplicateWindowSeconds)} seconds.`,
          thresholdValue: DUPLICATE_ROW_THRESHOLD,
          title: "Near-duplicate payment",
          unit: "rows",
        }),
      );
    }
  }

  return drafts;
};

const qualifyingRanges = (
  rows: readonly ParsedTransaction[],
  windowMs: number,
  minimumCount: number,
  countMustExceed: boolean,
): IndexRange[] => {
  const ranges: IndexRange[] = [];

  for (let start = 0; start < rows.length; start = start + 1) {
    const startRow = rows[start];

    if (startRow === undefined) {
      continue;
    }

    let end = start;

    for (let cursor = start + 1; cursor < rows.length; cursor = cursor + 1) {
      const candidate = rows[cursor];

      if (candidate === undefined) {
        continue;
      }

      if (candidate.timestampMs - startRow.timestampMs > windowMs) {
        break;
      }

      end = cursor;
    }

    const count = end - start + 1;
    const isQualifying = countMustExceed
      ? count > minimumCount
      : count >= minimumCount;

    if (isQualifying) {
      ranges.push({ end, start });
    }
  }

  return ranges;
};

const mergeRanges = (ranges: readonly IndexRange[]): IndexRange[] => {
  const merged: IndexRange[] = [];

  for (const range of ranges) {
    const last = merged.at(-1);

    if (last !== undefined && range.start <= last.end) {
      last.end = Math.max(last.end, range.end);
    } else {
      merged.push({ end: range.end, start: range.start });
    }
  }

  return merged;
};

const burstRows = (
  rows: readonly ParsedTransaction[],
  windowMs: number,
  minimumCount: number,
  countMustExceed: boolean,
): ParsedTransaction[][] => {
  const ordered = orderedByTime(rows);
  const ranges = mergeRanges(
    qualifyingRanges(ordered, windowMs, minimumCount, countMustExceed),
  );

  return ranges.map((range) => ordered.slice(range.start, range.end + 1));
};

const detectAbnormalAmounts = (
  transactions: readonly ParsedTransaction[],
  thresholds: RuleThresholds,
): AnomalyDraft[] => {
  const drafts: AnomalyDraft[] = [];

  for (const rows of groupBy(transactions, (row) => row.currency).values()) {
    const amounts = rows.map((row) => row.amount);
    const sampleMedian = median(amounts);
    const mad = median(
      amounts.map((amount) => Math.abs(amount - sampleMedian)),
    );
    const shouldUseMad = rows.length >= thresholds.minSampleSize && mad > 0;
    const upperBound =
      sampleMedian + thresholds.madMultiplier * MAD_CONSISTENCY_FACTOR * mad;

    for (const row of rows) {
      const isOverHardCap = row.amount > thresholds.abnormalHardCap;
      const isOverMadBound = shouldUseMad && row.amount > upperBound;

      if (!isOverHardCap && !isOverMadBound) {
        continue;
      }

      const isStatisticalOnly = isOverMadBound && !isOverHardCap;

      pushDraft(
        drafts,
        draftFromRows({
          measuredValue: row.amount,
          metadata: {},
          primaryKey: `row:${String(row.lineNumber)}:${row.eventId}`,
          rows: [row],
          rule: "ABNORMAL_TRANSACTION",
          severity: isStatisticalOnly ? "medium" : "high",
          summary: isStatisticalOnly
            ? `Amount ${String(row.amount)} ${row.currency} exceeds the robust upper bound.`
            : `Amount ${String(row.amount)} ${row.currency} exceeds the hard cap of ${String(thresholds.abnormalHardCap)}.`,
          thresholdValue: isStatisticalOnly
            ? upperBound
            : thresholds.abnormalHardCap,
          title: "Abnormal transaction amount",
          unit: row.currency,
        }),
      );
    }
  }

  return drafts;
};

const detectEventBursts = (
  transactions: readonly ParsedTransaction[],
  thresholds: RuleThresholds,
): AnomalyDraft[] => {
  const drafts: AnomalyDraft[] = [];
  const windowMs = thresholds.eventWindowMinutes * MS_PER_MINUTE;

  for (const [accountId, rows] of groupBy(
    transactions,
    (row) => row.accountId,
  )) {
    for (const burst of burstRows(
      rows,
      windowMs,
      thresholds.maxEventsInWindow,
      true,
    )) {
      const earliest = orderedByTime(burst)[0];

      if (earliest === undefined) {
        continue;
      }

      pushDraft(
        drafts,
        draftFromRows({
          measuredValue: burst.length,
          metadata: {},
          primaryKey: `burst:${earliest.timestamp}`,
          rows: burst,
          rule: "TOO_MANY_EVENTS",
          severity: "high",
          summary: `Account ${accountId} recorded ${String(burst.length)} events within ${String(thresholds.eventWindowMinutes)} minutes.`,
          thresholdValue: thresholds.maxEventsInWindow,
          title: "Too many events",
          unit: "events",
        }),
      );
    }
  }

  return drafts;
};

const followedByCompletion = (
  accountRows: readonly ParsedTransaction[],
  firstFailure: ParsedTransaction,
  failureWindowMs: number,
): boolean => {
  return accountRows.some((row) => {
    return (
      row.status === "completed" &&
      row.timestampMs > firstFailure.timestampMs &&
      row.timestampMs <= firstFailure.timestampMs + failureWindowMs
    );
  });
};

const detectRepeatedFailures = (
  transactions: readonly ParsedTransaction[],
  thresholds: RuleThresholds,
): AnomalyDraft[] => {
  const drafts: AnomalyDraft[] = [];
  const failureWindowMs = thresholds.failureWindowMinutes * MS_PER_MINUTE;

  for (const rows of groupBy(transactions, (row) => row.accountId).values()) {
    const failures = rows.filter((row) => row.status === "failed");

    for (const burst of burstRows(
      failures,
      failureWindowMs,
      thresholds.minFailuresInWindow,
      false,
    )) {
      const earliest = orderedByTime(burst)[0];

      if (earliest === undefined) {
        continue;
      }

      const isFollowedByCompletion = followedByCompletion(
        rows,
        earliest,
        failureWindowMs,
      );
      const metadata: Anomaly["metadata"] = {
        followedByCompletion: isFollowedByCompletion,
      };

      pushDraft(
        drafts,
        draftFromRows({
          measuredValue: burst.length,
          metadata,
          primaryKey: `burst:${earliest.timestamp}`,
          rows: burst,
          rule: "REPEATED_FAILURES",
          severity: "high",
          summary: `Account ${earliest.accountId} recorded ${String(burst.length)} failed transactions within ${String(thresholds.failureWindowMinutes)} minutes.`,
          thresholdValue: thresholds.minFailuresInWindow,
          title: "Repeated failures",
          unit: "failures",
        }),
      );
    }
  }

  return drafts;
};

const compareDrafts = (left: AnomalyDraft, right: AnomalyDraft): number => {
  const bySeverity = severityRank[left.severity] - severityRank[right.severity];

  if (bySeverity !== 0) {
    return bySeverity;
  }

  const byTime = left.timestampStart.localeCompare(right.timestampStart);

  if (byTime !== 0) {
    return byTime;
  }

  const byRule = left.rule.localeCompare(right.rule);

  if (byRule !== 0) {
    return byRule;
  }

  const byAccount = left.accountId.localeCompare(right.accountId);

  if (byAccount !== 0) {
    return byAccount;
  }

  return (left.rowNumbers[0] ?? 0) - (right.rowNumbers[0] ?? 0);
};

const assignIds = (drafts: readonly AnomalyDraft[]): Anomaly[] => {
  return drafts.toSorted(compareDrafts).map((draft, index) => {
    return {
      ...draft,
      id: `ANM-${String(index + 1).padStart(3, "0")}`,
    };
  });
};

export const detectAnomalies = (
  transactions: readonly ParsedTransaction[],
  // Positional so callers can pass `RuleThresholds` directly.
  // eslint-disable-next-line fsecond/prefer-destructured-optionals -- pinned detectAnomalies signature
  thresholds: RuleThresholds = DEFAULT_THRESHOLDS,
): Anomaly[] => {
  return assignIds([
    ...detectExactDuplicates(transactions),
    ...detectNearDuplicates(transactions, thresholds),
    ...detectAbnormalAmounts(transactions, thresholds),
    ...detectEventBursts(transactions, thresholds),
    ...detectRepeatedFailures(transactions, thresholds),
  ]);
};
