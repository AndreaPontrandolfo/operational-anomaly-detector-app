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

const citedAnomalyIds = (anomalies: readonly Anomaly[]): string[] => {
  return anomalies.map((anomaly) => anomaly.id);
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

const buildThresholdFact = (
  context: SynthesisContext,
  anomalyIds: readonly string[],
): MeasuredFact => {
  const { thresholds } = context;

  return {
    anomaly_ids: [...anomalyIds],
    statement: `Configured thresholds include abnormal hard cap ${String(thresholds.abnormalHardCap)}, duplicate window ${String(thresholds.duplicateWindowSeconds)}, event window ${String(thresholds.eventWindowMinutes)}, failure window ${String(thresholds.failureWindowMinutes)}, MAD multiplier ${String(thresholds.madMultiplier)}, max events ${String(thresholds.maxEventsInWindow)}, min failures ${String(thresholds.minFailuresInWindow)}, and min sample size ${String(thresholds.minSampleSize)}.`,
  };
};

export const generateDeterministicSynthesis = (
  context: SynthesisContext,
): SynthesisContent => {
  const { anomalies, dataQuality, runName } = context;
  const anomalyIds = citedAnomalyIds(anomalies);
  const measuredFacts: MeasuredFact[] = [
    {
      anomaly_ids: anomalyIds,
      statement: `Detected ${String(anomalies.length)} anomalies across ${String(dataQuality.validRows)} valid rows out of ${String(dataQuality.totalRows)} total rows.`,
    },
    buildThresholdFact(context, anomalyIds),
  ];
  const reasonEntries = Object.entries(
    dataQuality.issueCountsByReason,
  ).toSorted(([left], [right]) => left.localeCompare(right));

  for (const [reason, count] of reasonEntries) {
    measuredFacts.push({
      anomaly_ids: [...anomalyIds],
      statement: `Malformed-row reason ${reason} was counted ${String(count)} times.`,
    });
  }

  for (const anomaly of anomalies) {
    measuredFacts.push(buildAnomalyFact(anomaly));
  }

  const hypotheses =
    anomalies.length === 0
      ? [
          {
            hypothesis: "No configured rule threshold was crossed in this run.",
            related_anomaly_ids: [],
            suggested_check:
              "Confirm the sample window and threshold settings cover the period you expected to monitor.",
          },
        ]
      : anomalies.map((anomaly) => {
          return {
            hypothesis: hypothesisCopy[anomaly.rule].hypothesis,
            related_anomaly_ids: [anomaly.id],
            suggested_check: hypothesisCopy[anomaly.rule].suggested_check,
          };
        });

  return {
    data_limitations: [
      `${String(dataQuality.malformedCount)} malformed rows were excluded for ${runName}.`,
    ],
    hypotheses,
    measured_facts: measuredFacts,
  };
};
