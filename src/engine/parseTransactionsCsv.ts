import { type Info, parse } from "csv-parse/sync";
import { CsvValidationError } from "./CsvValidationError";
import {
  CSV_LIMITS,
  type DataQualityReport,
  DataQualityReportSchema,
  type ParsedTransaction,
  ParsedTransactionSchema,
  TransactionStatusSchema,
} from "./schemas";

interface CsvRowWithInfo {
  info: Info;
  record: string[];
}

const requiredHeaders = [
  "event_id",
  "timestamp",
  "account_id",
  "amount",
  "currency",
  "status",
] as const;

const headerAliases = new Map<string, string>([
  ["account_id", "account_id"],
  ["amount", "amount"],
  ["country", "country"],
  ["created_at", "timestamp"],
  ["currency", "currency"],
  ["customer_id", "account_id"],
  ["event_id", "event_id"],
  ["event_type", "type"],
  ["status", "status"],
  ["time", "timestamp"],
  ["timestamp", "timestamp"],
  ["transaction_id", "event_id"],
  ["tx_id", "event_id"],
  ["type", "type"],
  ["user_id", "account_id"],
]);

const isoDatetimePattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
const currencyPattern = /^[A-Z]{3}$/;

const normalizeHeader = (header: string): string => {
  return header
    .trim()
    .toLowerCase()
    .replaceAll(/[\s-]+/g, "_");
};

const isValidTimestamp = (value: string): boolean => {
  return isoDatetimePattern.test(value) && Number.isFinite(Date.parse(value));
};

const buildRawRow = (
  headers: readonly string[],
  row: readonly string[],
): Record<string, string> => {
  const raw: Record<string, string> = {};

  for (const [index, header] of headers.entries()) {
    const value = row[index];

    if (value === undefined) {
      continue;
    }

    raw[header] = value;
  }

  for (const [extraIndex, value] of row.slice(headers.length).entries()) {
    raw[`extra_column_${String(extraIndex + 1)}`] = value;
  }

  return raw;
};

const incrementIssueCount = (
  issueCountsByReason: Record<string, number>,
  reasons: readonly string[],
): void => {
  for (const reason of reasons) {
    issueCountsByReason[reason] = (issueCountsByReason[reason] ?? 0) + 1;
  }
};

export const parseTransactionsCsv = (
  csvText: string,
): { dataQuality: DataQualityReport; transactions: ParsedTransaction[] } => {
  const csvByteLength = new TextEncoder().encode(csvText).byteLength;

  if (csvByteLength > CSV_LIMITS.maxBytes) {
    throw new CsvValidationError(
      "FILE_TOO_LARGE",
      `CSV file exceeds ${String(CSV_LIMITS.maxBytes)} bytes.`,
    );
  }

  if (csvText.replace(/^\uFEFF/, "").trim().length === 0) {
    throw new CsvValidationError("EMPTY_FILE", "CSV file is empty.");
  }

  let parsedRows: CsvRowWithInfo[];

  try {
    parsedRows = parse(csvText, {
      bom: true,
      columns: false,
      info: true,
      relax_column_count: true,
      skip_empty_lines: true,
      trim: true,
    }) as unknown as CsvRowWithInfo[];
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to parse CSV input.";

    throw new CsvValidationError("PARSE_ERROR", message);
  }

  const headerRow = parsedRows[0];

  if (headerRow === undefined) {
    throw new CsvValidationError(
      "MISSING_HEADERS",
      "CSV header row is missing.",
      { missingHeaders: [...requiredHeaders] },
    );
  }

  const detectedHeaders: string[] = [];
  const mappedAliases: Record<string, string> = {};

  for (const [index, originalHeader] of headerRow.record.entries()) {
    const trimmedHeader = originalHeader.trim();
    const normalizedHeader = normalizeHeader(trimmedHeader);
    const canonicalHeader =
      headerAliases.get(normalizedHeader) ??
      (normalizedHeader.length > 0
        ? normalizedHeader
        : `column_${String(index + 1)}`);

    detectedHeaders.push(canonicalHeader);

    if (trimmedHeader !== canonicalHeader) {
      mappedAliases[canonicalHeader] = trimmedHeader;
    }
  }

  const missingHeaders = requiredHeaders.filter(
    (header) => !detectedHeaders.includes(header),
  );

  if (missingHeaders.length > 0) {
    throw new CsvValidationError(
      "MISSING_HEADERS",
      `CSV is missing required headers: ${missingHeaders.join(", ")}.`,
      { missingHeaders },
    );
  }

  const dataRows = parsedRows.slice(1);

  if (dataRows.length > CSV_LIMITS.maxRows) {
    throw new CsvValidationError(
      "TOO_MANY_ROWS",
      `CSV exceeds ${String(CSV_LIMITS.maxRows)} data rows.`,
    );
  }

  const transactions: ParsedTransaction[] = [];
  const quarantinedRows: DataQualityReport["quarantinedRows"] = [];
  const issueCountsByReason: Record<string, number> = {};

  for (const row of dataRows) {
    const raw = buildRawRow(detectedHeaders, row.record);
    const reasons: string[] = [];

    if (row.record.length !== detectedHeaders.length) {
      reasons.push("INVALID_COLUMN_COUNT");
    }

    const eventId = raw.event_id?.trim() ?? "";

    if (eventId.length === 0) {
      reasons.push("MISSING_EVENT_ID");
    }

    const timestamp = raw.timestamp?.trim() ?? "";

    if (!isValidTimestamp(timestamp)) {
      reasons.push("INVALID_TIMESTAMP");
    }

    const accountId = raw.account_id?.trim() ?? "";

    if (accountId.length === 0) {
      reasons.push("MISSING_ACCOUNT_ID");
    }

    const amountValue = raw.amount?.trim() ?? "";
    const amount = Number(amountValue);

    if (amountValue.length === 0 || !Number.isFinite(amount) || amount < 0) {
      reasons.push("INVALID_AMOUNT");
    }

    const currency = (raw.currency?.trim() ?? "").toUpperCase();

    if (!currencyPattern.test(currency)) {
      reasons.push("INVALID_CURRENCY");
    }

    const statusCandidate = (raw.status?.trim() ?? "").toLowerCase();
    const statusResult = TransactionStatusSchema.safeParse(statusCandidate);

    if (!statusResult.success) {
      reasons.push("INVALID_STATUS");
    }

    if (reasons.length > 0) {
      const [firstReason, ...remainingReasons] = reasons;

      if (firstReason === undefined) {
        continue;
      }

      const quarantinedReasons: [string, ...string[]] = [
        firstReason,
        ...remainingReasons,
      ];

      incrementIssueCount(issueCountsByReason, reasons);
      quarantinedRows.push({
        lineNumber: row.info.lines,
        raw,
        reasons: quarantinedReasons,
      });

      continue;
    }

    const country = raw.country?.trim();
    const timestampMs = Date.parse(timestamp);
    const type = raw.type?.trim();
    const parsedTransaction = ParsedTransactionSchema.parse({
      accountId,
      amount,
      ...(country ? { country } : {}),
      currency,
      eventId,
      lineNumber: row.info.lines,
      raw,
      status: statusResult.data,
      timestamp,
      timestampMs,
      ...(type ? { type } : {}),
    });

    transactions.push(parsedTransaction);
  }

  const dataQuality = DataQualityReportSchema.parse({
    detectedHeaders,
    issueCountsByReason,
    mappedAliases,
    quarantinedCount: quarantinedRows.length,
    quarantinedRows,
    totalRows: dataRows.length,
    validRows: transactions.length,
  });

  return {
    dataQuality,
    transactions,
  };
};
