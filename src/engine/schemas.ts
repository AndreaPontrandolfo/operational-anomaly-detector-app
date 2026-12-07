import * as z from "zod";

const rawRowSchema = z.record(z.string().min(1), z.string().trim());
const issueCountsByReasonSchema = z.record(
  z.string().min(1),
  z.int().nonnegative(),
);
const mappedAliasesSchema = z.record(z.string().min(1), z.string().trim());
const synthesisModeSchema = z.enum(["gemini", "demo", "fallback"]);
const sourceSchema = z.enum(["upload", "sample"]);

const ruleIdSchema = z.enum([
  "DUPLICATE_TRANSACTION",
  "ABNORMAL_TRANSACTION",
  "TOO_MANY_EVENTS",
  "REPEATED_FAILURES",
]);

type RuleId = z.output<typeof ruleIdSchema>;

const severitySchema = z.enum(["low", "medium", "high"]);

type Severity = z.output<typeof severitySchema>;

const transactionStatusSchema = z.enum([
  "completed",
  "failed",
  "pending",
  "reversed",
]);

type TransactionStatus = z.output<typeof transactionStatusSchema>;

const triageStatusSchema = z.enum([
  "unreviewed",
  "confirmed",
  "false_positive",
  "investigate",
]);

type TriageStatus = z.output<typeof triageStatusSchema>;

const ruleThresholdsSchema = z.strictObject({
  abnormalHardCap: z.number().nonnegative(),
  duplicateWindowSeconds: z.int().nonnegative(),
  eventWindowMinutes: z.int().nonnegative(),
  failureWindowMinutes: z.int().nonnegative(),
  madMultiplier: z.number().nonnegative(),
  maxEventsInWindow: z.int().nonnegative(),
  minFailuresInWindow: z.int().nonnegative(),
  minSampleSize: z.int().nonnegative(),
});

type RuleThresholds = z.output<typeof ruleThresholdsSchema>;

const defaultThresholds: RuleThresholds = {
  abnormalHardCap: 10_000,
  duplicateWindowSeconds: 60,
  eventWindowMinutes: 10,
  failureWindowMinutes: 15,
  madMultiplier: 5,
  maxEventsInWindow: 5,
  minFailuresInWindow: 3,
  minSampleSize: 10,
};

const parsedTransactionSchema = z.strictObject({
  accountId: z.string().trim().min(1),
  amount: z.number().nonnegative(),
  country: z.string().trim().min(1).optional(),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/),
  eventId: z.string().trim().min(1),
  lineNumber: z.int().positive(),
  raw: rawRowSchema,
  status: transactionStatusSchema,
  timestamp: z.string().trim().min(1),
  timestampMs: z.int(),
  type: z.string().trim().min(1).optional(),
});

type ParsedTransaction = z.output<typeof parsedTransactionSchema>;

const quarantinedRowSchema = z.strictObject({
  lineNumber: z.int().positive(),
  raw: rawRowSchema,
  reasons: z.tuple([z.string().trim().min(1)], z.string().trim().min(1)),
});

type QuarantinedRow = z.output<typeof quarantinedRowSchema>;

const dataQualityReportSchema = z.strictObject({
  detectedHeaders: z.array(z.string().trim().min(1)),
  issueCountsByReason: issueCountsByReasonSchema,
  mappedAliases: mappedAliasesSchema,
  quarantinedCount: z.int().nonnegative(),
  quarantinedRows: z.array(quarantinedRowSchema),
  totalRows: z.int().nonnegative(),
  validRows: z.int().nonnegative(),
});

type DataQualityReport = z.output<typeof dataQualityReportSchema>;

const evidenceRowSchema = z.strictObject({
  accountId: z.string().trim().min(1),
  amount: z.number().nonnegative(),
  country: z.string().trim().min(1).optional(),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/),
  eventId: z.string().trim().min(1),
  lineNumber: z.int().positive(),
  status: transactionStatusSchema,
  timestamp: z.string().trim().min(1),
  type: z.string().trim().min(1).optional(),
});

type EvidenceRow = z.output<typeof evidenceRowSchema>;

const anomalySchema = z.strictObject({
  accountId: z.string().trim().min(1),
  eventIds: z.array(z.string().trim().min(1)),
  evidenceRows: z.array(evidenceRowSchema),
  fingerprint: z.string().trim().min(1),
  id: z.string().trim().min(1),
  measuredValue: z.number(),
  metadata: z.record(z.string().min(1), z.json()),
  rowNumbers: z.array(z.int().positive()),
  rule: ruleIdSchema,
  severity: severitySchema,
  summary: z.string().trim().min(1),
  thresholdValue: z.number(),
  timestampEnd: z.string().trim().min(1),
  timestampStart: z.string().trim().min(1),
  title: z.string().trim().min(1),
  unit: z.string().trim().min(1),
});

type Anomaly = z.output<typeof anomalySchema>;

const triageEntrySchema = z.strictObject({
  note: z.string().trim(),
  status: triageStatusSchema,
  updatedAt: z.string().trim().min(1),
});

type TriageEntry = z.output<typeof triageEntrySchema>;

const measuredFactSchema = z.strictObject({
  anomaly_ids: z.array(z.string().trim().min(1)),
  statement: z.string().trim().min(1),
});

type MeasuredFact = z.output<typeof measuredFactSchema>;

const hypothesisSchema = z.strictObject({
  hypothesis: z.string().trim().min(1),
  related_anomaly_ids: z.array(z.string().trim().min(1)),
  suggested_check: z.string().trim().min(1),
});

type Hypothesis = z.output<typeof hypothesisSchema>;

const synthesisContentSchema = z.strictObject({
  data_limitations: z.array(z.string().trim().min(1)),
  hypotheses: z.array(hypothesisSchema),
  measured_facts: z.array(measuredFactSchema),
});

type SynthesisContent = z.output<typeof synthesisContentSchema>;

const verificationViolationCodeSchema = z.enum([
  "UNKNOWN_ANOMALY_ID",
  "MISSING_ANOMALY_CITATION",
  "UNGROUNDED_NUMBER",
  "CAUSAL_LANGUAGE_IN_FACT",
  "MISSING_DATA_LIMITATION",
  "INVALID_RESPONSE_FORMAT",
]);

const verificationViolationSchema = z.strictObject({
  code: verificationViolationCodeSchema,
  field: z.string().trim().min(1),
  message: z.string().trim().min(1),
});

type VerificationViolation = z.output<typeof verificationViolationSchema>;

const synthesisAuditSchema = z.strictObject({
  attempts: z.int().nonnegative(),
  fallbackReason: z.string().trim().min(1).optional(),
  generatedAt: z.string().trim().min(1),
  mode: synthesisModeSchema,
  model: z.string().trim().min(1).optional(),
  provider: z.string().trim().min(1),
  verifierPassed: z.boolean(),
  violationsCaught: z.array(verificationViolationSchema),
});

type SynthesisAudit = z.output<typeof synthesisAuditSchema>;

// Loose object so older local runs that still store `stale` keep parsing.
const synthesisRecordSchema = z.object({
  audit: synthesisAuditSchema,
  content: synthesisContentSchema,
});

type SynthesisRecord = z.output<typeof synthesisRecordSchema>;

const timelineBucketSchema = z.strictObject({
  anomalousEvents: z.int().nonnegative(),
  label: z.string().trim().min(1),
  timestampIso: z.string().trim().min(1),
  transactions: z.int().nonnegative(),
});

type TimelineBucket = z.output<typeof timelineBucketSchema>;

const ruleBreakdownItemSchema = z.strictObject({
  confirmed: z.int().nonnegative(),
  falsePositive: z.int().nonnegative(),
  investigate: z.int().nonnegative(),
  rule: ruleIdSchema,
  total: z.int().nonnegative(),
  unreviewed: z.int().nonnegative(),
});

type RuleBreakdownItem = z.output<typeof ruleBreakdownItemSchema>;

const analysisRunSchema = z.strictObject({
  anomalies: z.array(anomalySchema),
  createdAt: z.string().trim().min(1),
  dataQuality: dataQualityReportSchema,
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  // Keep the uploaded payload verbatim; trim would strip a leading BOM and trailing blank lines.
  // eslint-disable-next-line zod/prefer-string-schema-with-trim
  rawCsv: z.string(),
  sampleId: z.string().trim().min(1).optional(),
  source: sourceSchema,
  synthesis: synthesisRecordSchema,
  thresholds: ruleThresholdsSchema,
  timelineBuckets: z.array(timelineBucketSchema),
  triage: z.record(z.string().min(1), triageEntrySchema),
  updatedAt: z.string().trim().min(1),
});

type AnalysisRun = z.output<typeof analysisRunSchema>;

const runSummarySchema = z.strictObject({
  aiMode: synthesisModeSchema,
  anomalyCount: z.int().nonnegative(),
  createdAt: z.string().trim().min(1),
  falsePositiveRate: z.number().min(0).max(1).nullable(),
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  quarantinedCount: z.int().nonnegative(),
  sampleId: z.string().trim().min(1).optional(),
  source: sourceSchema,
  totalRows: z.int().nonnegative(),
  updatedAt: z.string().trim().min(1),
});

type RunSummary = z.output<typeof runSummarySchema>;

const historicTrendPointSchema = z.strictObject({
  anomalies: z.int().nonnegative(),
  createdAt: z.string().trim().min(1),
  label: z.string().trim().min(1),
  quarantinedRows: z.int().nonnegative(),
  runId: z.string().trim().min(1),
  runName: z.string().trim().min(1),
  validRows: z.int().nonnegative(),
});

type HistoricTrendPoint = z.output<typeof historicTrendPointSchema>;

const historicRuleDistributionItemSchema = z.strictObject({
  confirmed: z.int().nonnegative(),
  count: z.int().nonnegative(),
  falsePositive: z.int().nonnegative(),
  rule: ruleIdSchema,
});

type HistoricRuleDistributionItem = z.output<
  typeof historicRuleDistributionItemSchema
>;

const historicOverviewSchema = z.strictObject({
  overallFalsePositiveRate: z.number().min(0).max(1).nullable(),
  ruleDistribution: z.array(historicRuleDistributionItemSchema),
  runCount: z.int().nonnegative(),
  totalAnomalies: z.int().nonnegative(),
  totalQuarantinedRows: z.int().nonnegative(),
  totalRowsAnalyzed: z.int().nonnegative(),
  trends: z.array(historicTrendPointSchema),
});

type HistoricOverview = z.output<typeof historicOverviewSchema>;

const csvLimits = {
  maxBytes: 5 * 1024 * 1024,
  maxRows: 20_000,
} as const;

export {
  analysisRunSchema as AnalysisRunSchema,
  anomalySchema as AnomalySchema,
  csvLimits as CSV_LIMITS,
  dataQualityReportSchema as DataQualityReportSchema,
  defaultThresholds as DEFAULT_THRESHOLDS,
  evidenceRowSchema as EvidenceRowSchema,
  historicOverviewSchema as HistoricOverviewSchema,
  historicRuleDistributionItemSchema as HistoricRuleDistributionItemSchema,
  historicTrendPointSchema as HistoricTrendPointSchema,
  hypothesisSchema as HypothesisSchema,
  measuredFactSchema as MeasuredFactSchema,
  parsedTransactionSchema as ParsedTransactionSchema,
  quarantinedRowSchema as QuarantinedRowSchema,
  ruleBreakdownItemSchema as RuleBreakdownItemSchema,
  ruleIdSchema as RuleIdSchema,
  ruleThresholdsSchema as RuleThresholdsSchema,
  runSummarySchema as RunSummarySchema,
  severitySchema as SeveritySchema,
  synthesisAuditSchema as SynthesisAuditSchema,
  synthesisContentSchema as SynthesisContentSchema,
  synthesisRecordSchema as SynthesisRecordSchema,
  timelineBucketSchema as TimelineBucketSchema,
  transactionStatusSchema as TransactionStatusSchema,
  triageEntrySchema as TriageEntrySchema,
  triageStatusSchema as TriageStatusSchema,
  verificationViolationCodeSchema as VerificationViolationCodeSchema,
  verificationViolationSchema as VerificationViolationSchema,
};

export type {
  AnalysisRun,
  Anomaly,
  DataQualityReport,
  EvidenceRow,
  HistoricOverview,
  HistoricRuleDistributionItem,
  HistoricTrendPoint,
  Hypothesis,
  MeasuredFact,
  ParsedTransaction,
  QuarantinedRow,
  RuleBreakdownItem,
  RuleId,
  RuleThresholds,
  RunSummary,
  Severity,
  SynthesisAudit,
  SynthesisContent,
  SynthesisRecord,
  TimelineBucket,
  TransactionStatus,
  TriageEntry,
  TriageStatus,
  VerificationViolation,
};
