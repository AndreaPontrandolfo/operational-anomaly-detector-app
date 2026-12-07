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
const rowReferenceExpression = String.raw`\b(?:csv\s+)?(?:lines?|rows?)\s+\d+(?:\s*(?:and|to|[,–-])\s*\d+)*\b`;
const formattedNumberExpression = String.raw`(?<!\w)[$€£]?\d{1,3}(?:,\d{3})*(?:\.\d+)?%?(?!\w)`;
const plainNumberExpression = String.raw`\d+(?:\.\d+)?`;
const causalExpression = String.raw`\b(?:appears to be|caused by|due to|because|fraudulent|fraud|compromised|attack|bug|outage|likely|probably|possibly|suggests|indicates|implies)\b`;
const malformedAcknowledgementExpression =
  /\b(?:malformed|invalid|corrupt(?:ed)?|excluded|skipped|unparseable)\b/i;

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

const collectKnownRowNumbers = (anomalies: readonly Anomaly[]): Set<number> => {
  const rowNumbers = new Set<number>();

  for (const anomaly of anomalies) {
    for (const rowNumber of anomaly.rowNumbers) {
      rowNumbers.add(rowNumber);
    }
  }

  return rowNumbers;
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

const stripKnownRowReferences = (
  text: string,
  knownRowNumbers: ReadonlySet<number>,
): string => {
  if (knownRowNumbers.size === 0) {
    return text;
  }

  return text.replaceAll(
    new RegExp(rowReferenceExpression, "gi"),
    (reference) => {
      return reference.replaceAll(/\d+/g, (digits) => {
        const parsed = Number.parseInt(digits, 10);

        return knownRowNumbers.has(parsed) ? " " : digits;
      });
    },
  );
};

const stripGroundedTokens = (
  statement: string,
  anomalies: readonly Anomaly[],
  knownRowNumbers: ReadonlySet<number>,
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

  return stripKnownRowReferences(text, knownRowNumbers);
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
  knownRowNumbers: ReadonlySet<number>,
  allowed: ReadonlySet<number>,
): VerificationViolation[] => {
  const violations: VerificationViolation[] = [];
  const seen = new Set<number>();

  for (const value of extractNumbers(
    stripGroundedTokens(statement, anomalies, knownRowNumbers),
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
  knownRowNumbers: ReadonlySet<number>,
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
      knownRowNumbers,
      allowed,
    ),
    ...collectCausalLanguage(fact.statement, statementField),
  );

  return violations;
};

const verifyHypothesis = (
  hypothesis: SynthesisContent["hypotheses"][number],
  index: number,
  context: SynthesisContext,
  knownAnomalyIds: ReadonlySet<string>,
): VerificationViolation[] => {
  const idField = `hypotheses[${String(index)}].related_anomaly_ids`;
  const violations: VerificationViolation[] = [];

  if (
    context.anomalies.length > 0 &&
    hypothesis.related_anomaly_ids.length === 0
  ) {
    violations.push(
      buildViolation(
        "MISSING_ANOMALY_CITATION",
        idField,
        "Hypotheses must cite at least one anomaly id when anomalies are present.",
      ),
    );
  }

  violations.push(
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
  );

  return violations;
};

const acknowledgesMalformedRows = (limitations: readonly string[]): boolean => {
  return limitations.some((entry) =>
    malformedAcknowledgementExpression.test(entry),
  );
};

export const verifySynthesis = (
  content: SynthesisContent,
  context: SynthesisContext,
): VerificationResult => {
  const knownAnomalyIds = new Set(
    context.anomalies.map((anomaly) => anomaly.id),
  );
  const knownRowNumbers = collectKnownRowNumbers(context.anomalies);
  const allowed = buildNumericAllowlist(context);
  const violations: VerificationViolation[] = [];

  if (content.measured_facts.length === 0) {
    violations.push(
      buildViolation(
        "EMPTY_SYNTHESIS_SECTION",
        "measured_facts",
        "Synthesis must include at least one measured fact.",
      ),
    );
  } else if (
    context.anomalies.length > 0 &&
    !content.measured_facts.some((fact) => fact.anomaly_ids.length > 0)
  ) {
    violations.push(
      buildViolation(
        "MISSING_ANOMALY_CITATION",
        "measured_facts",
        "At least one measured fact must cite a detected anomaly when anomalies are present.",
      ),
    );
  }

  if (context.anomalies.length > 0 && content.hypotheses.length === 0) {
    violations.push(
      buildViolation(
        "EMPTY_SYNTHESIS_SECTION",
        "hypotheses",
        "Synthesis must include at least one hypothesis when anomalies are present.",
      ),
    );
  }

  for (const [index, fact] of content.measured_facts.entries()) {
    violations.push(
      ...verifyMeasuredFact(
        fact,
        index,
        context,
        knownAnomalyIds,
        knownRowNumbers,
        allowed,
      ),
    );
  }

  for (const [index, hypothesis] of content.hypotheses.entries()) {
    violations.push(
      ...verifyHypothesis(hypothesis, index, context, knownAnomalyIds),
    );
  }

  if (
    context.dataQuality.malformedCount > 0 &&
    !acknowledgesMalformedRows(content.data_limitations)
  ) {
    violations.push(
      buildViolation(
        "MISSING_DATA_LIMITATION",
        "data_limitations",
        "Data limitations must acknowledge malformed or excluded rows when invalid records were skipped.",
      ),
    );
  }

  return {
    passed: violations.length === 0,
    violations,
  };
};
