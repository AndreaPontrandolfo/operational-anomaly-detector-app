import type {
  Anomaly,
  DataQualityReport,
  RuleId,
  RuleThresholds,
  Severity,
  SynthesisContent,
  VerificationViolation,
} from "./schemas";

export interface SynthesisContext {
  runName: string;
  dataQuality: DataQualityReport;
  anomalies: readonly Anomaly[];
  thresholds: RuleThresholds;
}

export interface VerificationResult {
  passed: boolean;
  violations: VerificationViolation[];
}

const ruleIds: readonly RuleId[] = [
  "ABNORMAL_TRANSACTION",
  "DUPLICATE_TRANSACTION",
  "REPEATED_FAILURES",
  "TOO_MANY_EVENTS",
];

const severities: readonly Severity[] = ["high", "low", "medium"];

const numericTolerance = 0.01;
const percentageScale = 100;

const anomalyIdExpression = String.raw`\bANM-\d+\b`;
const isoTimestampExpression = String.raw`\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?`;
const isoDateExpression = String.raw`\d{4}-\d{2}-\d{2}`;
const formattedNumberExpression = String.raw`(?<!\w)[$€£]?\d{1,3}(?:,\d{3})*(?:\.\d+)?%?(?!\w)`;
const plainNumberExpression = String.raw`\d+(?:\.\d+)?`;
const causalExpression = String.raw`\b(?:appears to be|caused by|due to|because|fraudulent|fraud|compromised|attack|bug|outage|likely|probably|possibly|suggests|indicates|implies)\b`;

const buildViolation = (
  code: VerificationViolation["code"],
  field: string,
  message: string,
): VerificationViolation => {
  return { code, field, message };
};

const escapeRegExp = (value: string): string => {
  return value.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
};

const addFiniteNumber = (allowed: Set<number>, value: number): void => {
  if (Number.isFinite(value)) {
    allowed.add(value);
  }
};

const addPercentageVariants = (
  allowed: Set<number>,
  count: number,
  total: number,
): void => {
  if (!Number.isFinite(count) || !Number.isFinite(total) || total <= 0) {
    return;
  }

  const percentage = (count / total) * percentageScale;

  addFiniteNumber(allowed, Math.round(percentage));
  addFiniteNumber(allowed, Math.round(percentage * 10) / 10);
  addFiniteNumber(
    allowed,
    Math.round(percentage * percentageScale) / percentageScale,
  );
};

const countWhere = (
  anomalies: readonly Anomaly[],
  predicate: (anomaly: Anomaly) => boolean,
): number => {
  return anomalies.filter(predicate).length;
};

const buildNumericAllowlist = (context: SynthesisContext): Set<number> => {
  const { anomalies, dataQuality, thresholds } = context;
  const allowed = new Set<number>();
  const counts: number[] = [
    dataQuality.totalRows,
    dataQuality.validRows,
    dataQuality.malformedCount,
    anomalies.length,
    ...Object.values(dataQuality.issueCountsByReason),
  ];

  for (const ruleId of ruleIds) {
    counts.push(countWhere(anomalies, (anomaly) => anomaly.rule === ruleId));
  }

  for (const severity of severities) {
    counts.push(
      countWhere(anomalies, (anomaly) => anomaly.severity === severity),
    );
  }

  for (const anomaly of anomalies) {
    counts.push(anomaly.eventIds.length, anomaly.evidenceRows.length);
  }

  addFiniteNumber(allowed, 0);

  for (const count of counts) {
    addFiniteNumber(allowed, count);
  }

  for (const threshold of Object.values(thresholds)) {
    addFiniteNumber(allowed, threshold);
  }

  for (const anomaly of anomalies) {
    addFiniteNumber(allowed, anomaly.measuredValue);
    addFiniteNumber(allowed, anomaly.thresholdValue);

    for (const rowNumber of anomaly.rowNumbers) {
      addFiniteNumber(allowed, rowNumber);
    }
  }

  const denominators = [dataQuality.totalRows];

  if (anomalies.length > 0) {
    denominators.push(anomalies.length);
  }

  for (const count of counts) {
    for (const total of denominators) {
      addPercentageVariants(allowed, count, total);
    }
  }

  return allowed;
};

const collectIdTokens = (anomalies: readonly Anomaly[]): string[] => {
  const tokens = new Set<string>();

  for (const anomaly of anomalies) {
    tokens.add(anomaly.accountId);

    for (const eventId of anomaly.eventIds) {
      tokens.add(eventId);
    }

    for (const row of anomaly.evidenceRows) {
      tokens.add(row.accountId);
      tokens.add(row.eventId);
    }
  }

  return [...tokens]
    .filter((token) => token.length > 0)
    .toSorted((left, right) => right.length - left.length);
};

const stripGroundedTokens = (
  statement: string,
  anomalies: readonly Anomaly[],
): string => {
  let text = statement
    .replaceAll(new RegExp(anomalyIdExpression, "gi"), " ")
    .replaceAll(new RegExp(isoTimestampExpression, "g"), " ")
    .replaceAll(new RegExp(isoDateExpression, "g"), " ");

  for (const token of collectIdTokens(anomalies)) {
    text = text.replaceAll(
      new RegExp(`(?<!\\w)${escapeRegExp(token)}(?!\\w)`, "g"),
      " ",
    );
  }

  return text;
};

const parseNumericToken = (token: string): number | null => {
  const normalized = token.replaceAll(/[$€£,%]/g, "");

  if (normalized.length === 0) {
    return null;
  }

  const value = Number.parseFloat(normalized);

  return Number.isFinite(value) ? value : null;
};

const collectParsedNumbers = (
  tokens: Iterable<string>,
  numbers: number[],
): void => {
  for (const token of tokens) {
    const value = parseNumericToken(token);

    if (value !== null) {
      numbers.push(value);
    }
  }
};

const extractNumbers = (statement: string): number[] => {
  const numbers: number[] = [];
  const formattedTokens: string[] = [];
  const withoutFormatted = statement.replaceAll(
    new RegExp(formattedNumberExpression, "g"),
    (token) => {
      formattedTokens.push(token);

      return " ".repeat(token.length);
    },
  );
  const plainTokens = [
    ...withoutFormatted.matchAll(new RegExp(plainNumberExpression, "g")),
  ].map((match) => match[0]);

  collectParsedNumbers(formattedTokens, numbers);
  collectParsedNumbers(plainTokens, numbers);

  return numbers;
};

const isGroundedNumber = (
  value: number,
  allowed: ReadonlySet<number>,
): boolean => {
  for (const candidate of allowed) {
    if (Math.abs(candidate - value) <= numericTolerance) {
      return true;
    }
  }

  return false;
};

const isKnownAnomalyId = (
  anomalyId: string,
  knownAnomalyIds: ReadonlySet<string>,
): boolean => {
  if (knownAnomalyIds.has(anomalyId)) {
    return true;
  }

  const normalized = anomalyId.toUpperCase();

  for (const candidate of knownAnomalyIds) {
    if (candidate.toUpperCase() === normalized) {
      return true;
    }
  }

  return false;
};

const collectUnknownIdViolations = (
  anomalyIds: readonly string[],
  field: string,
  knownAnomalyIds: ReadonlySet<string>,
): VerificationViolation[] => {
  const violations: VerificationViolation[] = [];
  const seen = new Set<string>();

  for (const anomalyId of anomalyIds) {
    if (seen.has(anomalyId) || isKnownAnomalyId(anomalyId, knownAnomalyIds)) {
      continue;
    }

    seen.add(anomalyId);
    violations.push(
      buildViolation(
        "UNKNOWN_ANOMALY_ID",
        field,
        `Unknown anomaly id ${anomalyId}.`,
      ),
    );
  }

  return violations;
};

const collectUnknownMentions = (
  text: string,
  field: string,
  knownAnomalyIds: ReadonlySet<string>,
): VerificationViolation[] => {
  const violations: VerificationViolation[] = [];
  const seen = new Set<string>();

  for (const match of text.matchAll(new RegExp(anomalyIdExpression, "gi"))) {
    const anomalyId = match[0];

    if (seen.has(anomalyId) || isKnownAnomalyId(anomalyId, knownAnomalyIds)) {
      continue;
    }

    seen.add(anomalyId);
    violations.push(
      buildViolation(
        "UNKNOWN_ANOMALY_ID",
        field,
        `Unknown anomaly id ${anomalyId}.`,
      ),
    );
  }

  return violations;
};

const collectUngroundedNumbers = (
  statement: string,
  field: string,
  anomalies: readonly Anomaly[],
  allowed: ReadonlySet<number>,
): VerificationViolation[] => {
  const violations: VerificationViolation[] = [];
  const seen = new Set<number>();

  for (const value of extractNumbers(
    stripGroundedTokens(statement, anomalies),
  )) {
    if (seen.has(value)) {
      continue;
    }

    seen.add(value);

    if (isGroundedNumber(value, allowed)) {
      continue;
    }

    violations.push(
      buildViolation(
        "UNGROUNDED_NUMBER",
        field,
        `Ungrounded number ${String(value)}.`,
      ),
    );
  }

  return violations;
};

const collectCausalLanguage = (
  statement: string,
  field: string,
): VerificationViolation[] => {
  return [...statement.matchAll(new RegExp(causalExpression, "gi"))].map(
    (match) => {
      return buildViolation(
        "CAUSAL_LANGUAGE_IN_FACT",
        field,
        `Causal or speculative language "${match[0]}" is not allowed in measured facts.`,
      );
    },
  );
};

const isMalformedRowsFact = (
  statement: string,
  context: SynthesisContext,
): boolean => {
  return (
    context.dataQuality.malformedCount > 0 &&
    /\bmalformed\b/i.test(statement) &&
    !/\banomal(?:y|ies)\b/i.test(statement)
  );
};

const verifyMeasuredFact = (
  fact: SynthesisContent["measured_facts"][number],
  index: number,
  context: SynthesisContext,
  knownAnomalyIds: ReadonlySet<string>,
  allowed: ReadonlySet<number>,
): VerificationViolation[] => {
  const idField = `measured_facts[${String(index)}].anomaly_ids`;
  const statementField = `measured_facts[${String(index)}].statement`;
  const violations: VerificationViolation[] = [];

  if (
    context.anomalies.length > 0 &&
    fact.anomaly_ids.length === 0 &&
    !isMalformedRowsFact(fact.statement, context)
  ) {
    violations.push(
      buildViolation(
        "MISSING_ANOMALY_CITATION",
        idField,
        "Measured facts must cite at least one anomaly id when anomalies are present.",
      ),
    );
  }

  violations.push(
    ...collectUnknownIdViolations(fact.anomaly_ids, idField, knownAnomalyIds),
    ...collectUnknownMentions(fact.statement, statementField, knownAnomalyIds),
    ...collectUngroundedNumbers(
      fact.statement,
      statementField,
      context.anomalies,
      allowed,
    ),
    ...collectCausalLanguage(fact.statement, statementField),
  );

  return violations;
};

const verifyHypothesis = (
  hypothesis: SynthesisContent["hypotheses"][number],
  index: number,
  knownAnomalyIds: ReadonlySet<string>,
): VerificationViolation[] => {
  const idField = `hypotheses[${String(index)}].related_anomaly_ids`;

  return [
    ...collectUnknownIdViolations(
      hypothesis.related_anomaly_ids,
      idField,
      knownAnomalyIds,
    ),
    ...collectUnknownMentions(
      hypothesis.hypothesis,
      `hypotheses[${String(index)}].hypothesis`,
      knownAnomalyIds,
    ),
    ...collectUnknownMentions(
      hypothesis.suggested_check,
      `hypotheses[${String(index)}].suggested_check`,
      knownAnomalyIds,
    ),
  ];
};

export const verifySynthesis = (
  content: SynthesisContent,
  context: SynthesisContext,
): VerificationResult => {
  const knownAnomalyIds = new Set(
    context.anomalies.map((anomaly) => anomaly.id),
  );
  const allowed = buildNumericAllowlist(context);
  const violations: VerificationViolation[] = [];

  for (const [index, fact] of content.measured_facts.entries()) {
    violations.push(
      ...verifyMeasuredFact(fact, index, context, knownAnomalyIds, allowed),
    );
  }

  for (const [index, hypothesis] of content.hypotheses.entries()) {
    violations.push(...verifyHypothesis(hypothesis, index, knownAnomalyIds));
  }

  if (
    context.dataQuality.malformedCount > 0 &&
    content.data_limitations.length === 0
  ) {
    violations.push(
      buildViolation(
        "MISSING_DATA_LIMITATION",
        "data_limitations",
        "Data limitations must acknowledge malformed rows when invalid records were excluded.",
      ),
    );
  }

  return {
    passed: violations.length === 0,
    violations,
  };
};
