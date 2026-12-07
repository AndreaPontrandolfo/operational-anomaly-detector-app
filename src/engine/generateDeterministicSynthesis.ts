import type {
  Anomaly,
  MeasuredFact,
  RuleId,
  SynthesisContent,
} from "./schemas";
import type { SynthesisContext } from "./verifySynthesis";

const hypothesisCopy: Record<
  RuleId,
  { hypothesis: string; suggested_check: string }
> = {
  ABNORMAL_TRANSACTION: {
    hypothesis:
      "The amount is likely outside this account's usual payment range.",
    suggested_check:
      "Compare this amount with prior payments in the same currency for the cited account.",
  },
  DUPLICATE_TRANSACTION: {
    hypothesis:
      "The repeated records are likely the same payment submitted more than once.",
    suggested_check:
      "Compare event ids, amounts, currency, and timestamps on the cited rows.",
  },
  REPEATED_FAILURES: {
    hypothesis:
      "The failed attempts may indicate a retry loop or a declined payment method.",
    suggested_check:
      "Review the failed statuses and whether a completed payment followed in the same window.",
  },
  TOO_MANY_EVENTS: {
    hypothesis:
      "The burst may indicate an automated retry or a batch process on one account.",
    suggested_check:
      "Inspect the event timestamps and confirm whether the burst matches a known integration.",
  },
};

const formatRows = (rowNumbers: readonly number[]): string => {
  if (rowNumbers.length === 0) {
    return "0 rows";
  }

  return `rows ${rowNumbers.join(", ")}`;
};

const buildAnomalyFact = (anomaly: Anomaly): MeasuredFact => {
  const primaryEventId = anomaly.eventIds[0];
  const eventText =
    primaryEventId === undefined ? "" : ` event ${primaryEventId}`;

  return {
    anomaly_ids: [anomaly.id],
    statement: `${anomaly.id} ${anomaly.rule} measured ${String(anomaly.measuredValue)} ${anomaly.unit} against threshold ${String(anomaly.thresholdValue)} across ${String(anomaly.eventIds.length)} events on account ${anomaly.accountId}${eventText} at ${anomaly.timestampStart} covering ${formatRows(anomaly.rowNumbers)}.`,
  };
};

const buildGroupedHypotheses = (
  anomalies: readonly Anomaly[],
): SynthesisContent["hypotheses"] => {
  if (anomalies.length === 0) {
    return [
      {
        hypothesis: "No configured rule threshold was crossed in this run.",
        related_anomaly_ids: [],
        suggested_check:
          "Confirm the sample window and threshold settings cover the period you expected to monitor.",
      },
    ];
  }

  const idsByRule = new Map<RuleId, string[]>();

  for (const anomaly of anomalies) {
    const existing = idsByRule.get(anomaly.rule);

    if (existing === undefined) {
      idsByRule.set(anomaly.rule, [anomaly.id]);
    } else {
      existing.push(anomaly.id);
    }
  }

  return [...idsByRule.entries()].map(([rule, anomalyIds]) => {
    return {
      hypothesis: hypothesisCopy[rule].hypothesis,
      related_anomaly_ids: anomalyIds,
      suggested_check: hypothesisCopy[rule].suggested_check,
    };
  });
};

const buildDataLimitations = (
  dataQuality: SynthesisContext["dataQuality"],
  runName: string,
): string[] => {
  const limitations = [
    `${String(dataQuality.malformedCount)} malformed rows were excluded for ${runName}.`,
  ];
  const reasonEntries = Object.entries(
    dataQuality.issueCountsByReason,
  ).toSorted(([left], [right]) => left.localeCompare(right));

  if (reasonEntries.length > 0) {
    const breakdown = reasonEntries
      .map(([reason, count]) => `${reason} (${String(count)})`)
      .join(", ");

    limitations.push(`Malformed-row reasons: ${breakdown}.`);
  }

  return limitations;
};

export const generateDeterministicSynthesis = (
  context: SynthesisContext,
): SynthesisContent => {
  const { anomalies, dataQuality, runName } = context;
  const measuredFacts: MeasuredFact[] =
    anomalies.length === 0
      ? [
          {
            anomaly_ids: [],
            statement: `Detected 0 anomalies across ${String(dataQuality.validRows)} valid rows out of ${String(dataQuality.totalRows)} total rows.`,
          },
        ]
      : anomalies.map((anomaly) => buildAnomalyFact(anomaly));

  return {
    data_limitations: buildDataLimitations(dataQuality, runName),
    hypotheses: buildGroupedHypotheses(anomalies),
    measured_facts: measuredFacts,
  };
};
