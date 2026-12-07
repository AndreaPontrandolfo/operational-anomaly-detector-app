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

const groupAnomaliesByRule = (
  anomalies: readonly Anomaly[],
): [RuleId, Anomaly[]][] => {
  const grouped = new Map<RuleId, Anomaly[]>();

  for (const anomaly of anomalies) {
    const existing = grouped.get(anomaly.rule);

    if (existing === undefined) {
      grouped.set(anomaly.rule, [anomaly]);
    } else {
      existing.push(anomaly);
    }
  }

  return [...grouped.entries()];
};

const buildRuleFact = (
  rule: RuleId,
  ruleAnomalies: readonly Anomaly[],
): MeasuredFact => {
  let peak = ruleAnomalies[0];

  for (const anomaly of ruleAnomalies) {
    if (peak === undefined || anomaly.measuredValue > peak.measuredValue) {
      peak = anomaly;
    }
  }

  const count = ruleAnomalies.length;
  const noun = count === 1 ? "anomaly" : "anomalies";
  const peakDetail =
    peak === undefined
      ? ""
      : ` (peak ${String(peak.measuredValue)} ${peak.unit}, threshold ${String(peak.thresholdValue)} ${peak.unit})`;

  return {
    anomaly_ids: ruleAnomalies.map((anomaly) => anomaly.id),
    statement: `${rule} flagged ${String(count)} ${noun}${peakDetail}.`,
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

  return groupAnomaliesByRule(anomalies).map(([rule, ruleAnomalies]) => {
    return {
      hypothesis: hypothesisCopy[rule].hypothesis,
      related_anomaly_ids: ruleAnomalies.map((anomaly) => anomaly.id),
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

const buildMalformedFact = (
  dataQuality: SynthesisContext["dataQuality"],
): MeasuredFact => {
  const subject = dataQuality.malformedCount === 1 ? "row was" : "rows were";

  return {
    anomaly_ids: [],
    statement: `${String(dataQuality.malformedCount)} of ${String(dataQuality.totalRows)} ${subject} malformed and excluded (${String(dataQuality.validRows)} valid rows analyzed).`,
  };
};

export const generateDeterministicSynthesis = (
  context: SynthesisContext,
): SynthesisContent => {
  const { anomalies, dataQuality, runName } = context;
  const anomalyFacts: MeasuredFact[] =
    anomalies.length === 0
      ? [
          {
            anomaly_ids: [],
            statement: `Detected 0 anomalies across ${String(dataQuality.validRows)} valid rows out of ${String(dataQuality.totalRows)} total rows.`,
          },
        ]
      : groupAnomaliesByRule(anomalies).map(([rule, ruleAnomalies]) =>
          buildRuleFact(rule, ruleAnomalies),
        );
  const measuredFacts: MeasuredFact[] =
    dataQuality.malformedCount > 0
      ? [buildMalformedFact(dataQuality), ...anomalyFacts]
      : anomalyFacts;

  return {
    data_limitations: buildDataLimitations(dataQuality, runName),
    hypotheses: buildGroupedHypotheses(anomalies),
    measured_facts: measuredFacts,
  };
};
