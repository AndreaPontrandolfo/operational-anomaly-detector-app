import { computeFalsePositiveRate } from "./computeFalsePositiveRate";
import type {
  AnalysisRun,
  Anomaly,
  DataQualityReport,
  SynthesisAudit,
  TriageEntry,
} from "./schemas";

const aiModeLabels = {
  demo: "Demo Mode",
  fallback: "Fallback Used",
  gemini: "Gemini Live",
} as const satisfies Record<SynthesisAudit["mode"], string>;

const escapeTableCell = (value: string): string => {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("|", "\\|")
    .replaceAll("\r\n", " ")
    .replaceAll("\n", " ")
    .replaceAll("\r", " ");
};

const tableRow = (cells: readonly string[]): string => {
  return `| ${cells.map((cell) => escapeTableCell(cell)).join(" | ")} |`;
};

const formatRate = (rate: number | null): string => {
  if (rate === null) {
    return "N/A";
  }

  return String(rate);
};

const formatYesNo = (value: boolean): string => {
  if (value) {
    return "yes";
  }

  return "no";
};

const formatCounts = (counts: Readonly<Record<string, number>>): string => {
  const keys = Object.keys(counts).toSorted();

  if (keys.length === 0) {
    return "none";
  }

  return keys.map((key) => `${key}: ${String(counts[key] ?? 0)}`).join("; ");
};

const formatAliases = (aliases: Readonly<Record<string, string>>): string => {
  const keys = Object.keys(aliases).toSorted();

  if (keys.length === 0) {
    return "none";
  }

  return keys.map((key) => `${key} → ${aliases[key] ?? ""}`).join("; ");
};

const triageFor = (
  triage: Readonly<Record<string, TriageEntry>>,
  anomalyId: string,
): { note: string; status: TriageEntry["status"] } => {
  const entry = triage[anomalyId];

  if (entry === undefined) {
    return { note: "", status: "unreviewed" };
  }

  return { note: entry.note, status: entry.status };
};

const joinLines = (lines: readonly string[]): string => lines.join("\n");

const runSection = (run: AnalysisRun, rateLabel: string): string => {
  const lines = [
    `# ${run.name}`,
    "",
    "## Run",
    "",
    `- **Run ID:** ${run.id}`,
    `- **Name:** ${run.name}`,
    `- **Source:** ${run.source}`,
  ];

  if (run.sampleId !== undefined) {
    lines.push(`- **Sample ID:** ${run.sampleId}`);
  }

  lines.push(
    `- **AI mode:** ${aiModeLabels[run.synthesis.audit.mode]}`,
    `- **False-positive rate:** ${rateLabel}`,
    `- **Created:** ${run.createdAt}`,
    `- **Updated:** ${run.updatedAt}`,
  );

  return joinLines(lines);
};

const thresholdSection = (run: AnalysisRun): string => {
  const { thresholds } = run;
  const rows: readonly (readonly [string, number])[] = [
    ["Abnormal hard cap", thresholds.abnormalHardCap],
    ["Duplicate window (seconds)", thresholds.duplicateWindowSeconds],
    ["Event window (minutes)", thresholds.eventWindowMinutes],
    ["Failure window (minutes)", thresholds.failureWindowMinutes],
    ["MAD multiplier", thresholds.madMultiplier],
    ["Max events in window", thresholds.maxEventsInWindow],
    ["Min failures in window", thresholds.minFailuresInWindow],
    ["Min sample size", thresholds.minSampleSize],
  ];

  return joinLines([
    "## Active Thresholds",
    "",
    tableRow(["Threshold", "Value"]),
    tableRow(["---", "---"]),
    ...rows.map(([label, value]) => tableRow([label, String(value)])),
  ]);
};

const dataQualitySection = (dataQuality: DataQualityReport): string => {
  return joinLines([
    "## Data Quality",
    "",
    `- **Total rows:** ${String(dataQuality.totalRows)}`,
    `- **Valid rows:** ${String(dataQuality.validRows)}`,
    `- **Quarantined rows:** ${String(dataQuality.quarantinedCount)}`,
    `- **Detected headers:** ${dataQuality.detectedHeaders.join(", ")}`,
    `- **Mapped aliases:** ${formatAliases(dataQuality.mappedAliases)}`,
    `- **Issue counts:** ${formatCounts(dataQuality.issueCountsByReason)}`,
    ...dataQuality.quarantinedRows.map(
      (row) => `- Line ${String(row.lineNumber)}: ${row.reasons.join("; ")}`,
    ),
  ]);
};

const measuredFactsSection = (run: AnalysisRun): string => {
  const { measured_facts: facts } = run.synthesis.content;
  const heading = run.synthesis.stale
    ? "## Measured Facts (Stale — regenerate required)"
    : "## Measured Facts (Verified)";
  const warning = run.synthesis.stale
    ? ["Rule thresholds changed after synthesis generation.", ""]
    : [];

  return joinLines([
    heading,
    "",
    ...warning,
    ...(facts.length === 0
      ? ["- None recorded."]
      : facts.map((fact) => `- ${fact.statement}`)),
  ]);
};

const hypothesesSection = (run: AnalysisRun): string => {
  const { hypotheses } = run.synthesis.content;
  const lines = ["## Unverified Hypotheses", ""];

  if (hypotheses.length === 0) {
    lines.push("- None recorded.");

    return joinLines(lines);
  }

  for (const hypothesis of hypotheses) {
    lines.push(
      `- ${hypothesis.hypothesis}`,
      `  - **Related anomalies:** ${hypothesis.related_anomaly_ids.join(", ")}`,
      `  - **Suggested check:** ${hypothesis.suggested_check}`,
    );
  }

  return joinLines(lines);
};

const limitationsSection = (run: AnalysisRun): string => {
  const { data_limitations: limitations } = run.synthesis.content;

  return joinLines([
    "## Data Limitations",
    "",
    ...(limitations.length === 0
      ? ["- None recorded."]
      : limitations.map((limitation) => `- ${limitation}`)),
  ]);
};

const anomalyTableRow = (
  anomaly: Anomaly,
  triage: Readonly<Record<string, TriageEntry>>,
): string => {
  const entry = triageFor(triage, anomaly.id);

  return tableRow([
    anomaly.id,
    anomaly.rule,
    anomaly.severity,
    anomaly.accountId,
    anomaly.rowNumbers.join(", "),
    entry.status,
    entry.note,
  ]);
};

const anomaliesSection = (run: AnalysisRun): string => {
  return joinLines([
    "## Anomalies",
    "",
    tableRow([
      "ID",
      "Rule",
      "Severity",
      "Account",
      "CSV lines",
      "Triage",
      "Note",
    ]),
    tableRow(["---", "---", "---", "---", "---", "---", "---"]),
    ...run.anomalies.map((anomaly) => anomalyTableRow(anomaly, run.triage)),
  ]);
};

const auditSection = (run: AnalysisRun): string => {
  const { audit, stale: isStale } = run.synthesis;
  const lines = [
    "## Verifier Audit",
    "",
    `- **Provider:** ${audit.provider}`,
    `- **Mode:** ${audit.mode}`,
  ];

  if (audit.model !== undefined) {
    lines.push(`- **Model:** ${audit.model}`);
  }

  lines.push(
    `- **Attempts:** ${String(audit.attempts)}`,
    `- **Verifier passed:** ${formatYesNo(audit.verifierPassed)}`,
    `- **Generated at:** ${audit.generatedAt}`,
  );

  if (audit.fallbackReason !== undefined) {
    lines.push(`- **Fallback reason:** ${audit.fallbackReason}`);
  }

  lines.push(
    `- **Synthesis stale:** ${formatYesNo(isStale)}`,
    "- **Violations caught:**",
  );

  if (audit.violationsCaught.length === 0) {
    lines.push("  - None.");

    return joinLines(lines);
  }

  for (const violation of audit.violationsCaught) {
    lines.push(
      `- ${violation.code} (${violation.field}): ${violation.message}`,
    );
  }

  return joinLines(lines);
};

export const buildMarkdownReport = (run: AnalysisRun): string => {
  const rateLabel = formatRate(
    computeFalsePositiveRate(run.triage, run.anomalies),
  );

  return `${[
    runSection(run, rateLabel),
    thresholdSection(run),
    dataQualitySection(run.dataQuality),
    measuredFactsSection(run),
    hypothesesSection(run),
    limitationsSection(run),
    anomaliesSection(run),
    auditSection(run),
  ].join("\n\n")}\n`;
};
