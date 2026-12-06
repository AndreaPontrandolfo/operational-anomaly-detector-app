import { describe, expect, test } from "vitest";
import { parseTransactionsCsv } from "./parseTransactionsCsv";

const REQUIRED_HEADER =
  "event_id,timestamp,account_id,type,amount,currency,status,country";

describe("parseTransactionsCsv", () => {
  test("parses valid rows with exact 1-based CSV line numbers", () => {
    const csv = [
      REQUIRED_HEADER,
      "evt-1,2026-01-02T03:04:05.000Z,acct-1,card,12.5,eur,completed,it",
      "evt-2,2026-01-02T03:05:05.000Z,acct-2,bank,8,USD,pending,us",
    ].join("\n");

    const result = parseTransactionsCsv(csv);

    expect(result.transactions).toHaveLength(2);
    expect(result.transactions[0]).toMatchObject({
      amount: 12.5,
      currency: "EUR",
      eventId: "evt-1",
      lineNumber: 2,
      status: "completed",
    });
    expect(result.transactions[1]).toMatchObject({
      currency: "USD",
      eventId: "evt-2",
      lineNumber: 3,
      status: "pending",
    });
    expect(result.dataQuality.quarantinedCount).toBe(0);
  });

  test("normalizes header whitespace, casing, and aliases", () => {
    const csv = [
      " TX_ID , Created_At , customer_id , event_type , Amount , Currency , Status , Country ",
      "evt-1,2026-01-02T03:04:05.000Z,acct-1,card,12.5,usd,completed,GB",
    ].join("\n");

    const result = parseTransactionsCsv(csv);

    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      accountId: "acct-1",
      eventId: "evt-1",
      lineNumber: 2,
      timestamp: "2026-01-02T03:04:05.000Z",
      type: "card",
    });
    expect(result.dataQuality.detectedHeaders).toStrictEqual([
      "event_id",
      "timestamp",
      "account_id",
      "type",
      "amount",
      "currency",
      "status",
      "country",
    ]);
    expect(result.dataQuality.mappedAliases).toStrictEqual({
      amount: "Amount",
      event_id: "TX_ID",
      account_id: "customer_id",
      country: "Country",
      currency: "Currency",
      status: "Status",
      timestamp: "Created_At",
      type: "event_type",
    });
  });

  test("maps transaction_id, time, and user_id headers", () => {
    const csv = [
      "transaction_id,time,user_id,amount,currency,status",
      "evt-9,2026-01-02T03:04:05.000Z,acct-9,12.5,usd,completed",
    ].join("\n");

    const result = parseTransactionsCsv(csv);

    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      accountId: "acct-9",
      eventId: "evt-9",
      timestamp: "2026-01-02T03:04:05.000Z",
    });
    expect(result.dataQuality.detectedHeaders).toStrictEqual([
      "event_id",
      "timestamp",
      "account_id",
      "amount",
      "currency",
      "status",
    ]);
    expect(result.dataQuality.mappedAliases).toStrictEqual({
      account_id: "user_id",
      event_id: "transaction_id",
      timestamp: "time",
    });
    expect(result.dataQuality.quarantinedCount).toBe(0);
  });

  test("strips UTF-8 BOM, handles CRLF line endings, quoted commas, and trailing blank lines", () => {
    const csv =
      "\uFEFFevent_id,timestamp,account_id,type,amount,currency,status,country\r\n" +
      'evt-1,2026-01-02T03:04:05.000Z,acct-1,"card,online",12.5,usd,completed,US\r\n' +
      "\r\n" +
      "evt-2,2026-01-02T03:05:05.000Z,acct-2,bank,18,eur,failed,DE\r\n" +
      "\r\n";

    const result = parseTransactionsCsv(csv);

    expect(result.transactions).toHaveLength(2);
    expect(result.transactions[0]).toMatchObject({
      eventId: "evt-1",
      lineNumber: 2,
      type: "card,online",
    });
    expect(result.transactions[1]).toMatchObject({
      eventId: "evt-2",
      lineNumber: 4,
    });
    expect(result.dataQuality.quarantinedCount).toBe(0);
  });

  test("rejects empty file and missing required headers with CsvValidationError", () => {
    expect(() => {
      parseTransactionsCsv("");
    }).toThrow(
      expect.objectContaining({
        code: "EMPTY_FILE",
      }),
    );

    expect(() => {
      parseTransactionsCsv(
        [
          "event_id,timestamp,account_id,amount",
          "evt-1,2026-01-02T03:04:05.000Z,acct-1,12.5",
        ].join("\n"),
      );
    }).toThrow(
      expect.objectContaining({
        code: "MISSING_HEADERS",
        missingHeaders: ["currency", "status"],
      }),
    );

    expect(() => {
      parseTransactionsCsv(
        [
          "event_id,timestamp,account_id,amount,currency,status",
          "evt-1,2026-01-02T03:04:05.000Z,acct-1,12.5,usd,completed",
        ].join("\n"),
      );
    }).not.toThrow();
  });

  test("quarantines malformed rows without dropping or corrupting valid rows", () => {
    const csv = [
      REQUIRED_HEADER,
      "evt-valid-1,2026-01-02T03:04:05.000Z,acct-1,card,12.5,usd,completed,US",
      "evt-bad-ts,not-a-timestamp,acct-2,card,12.5,usd,completed,US",
      "evt-missing-account,2026-01-02T03:06:05.000Z,,card,12.5,usd,completed,US",
      "evt-negative,2026-01-02T03:07:05.000Z,acct-4,card,-5,usd,completed,US",
      "evt-nan,2026-01-02T03:08:05.000Z,acct-5,card,abc,usd,completed,US",
      "evt-bad-currency,2026-01-02T03:09:05.000Z,acct-6,card,12.5,US,completed,US",
      "evt-bad-status,2026-01-02T03:10:05.000Z,acct-7,card,12.5,usd,refunded,US",
      "evt-extra,2026-01-02T03:11:05.000Z,acct-8,card,12.5,usd,completed,US,EXTRA",
      "evt-valid-2,2026-01-02T03:12:05.000Z,acct-9,bank,99,eur,pending,DE",
      "evt-missing-column,2026-01-02T03:13:05.000Z,acct-10,bank,99,eur,pending",
    ].join("\n");

    const result = parseTransactionsCsv(csv);

    expect(
      result.transactions.map((transaction) => transaction.eventId),
    ).toStrictEqual(["evt-valid-1", "evt-valid-2"]);
    expect(result.dataQuality.quarantinedCount).toBe(8);
    expect(result.dataQuality.quarantinedRows).toHaveLength(8);
    expect(
      result.dataQuality.quarantinedRows.map((row) => {
        return {
          lineNumber: row.lineNumber,
          reasons: row.reasons.length,
        };
      }),
    ).toStrictEqual([
      { lineNumber: 3, reasons: 1 },
      { lineNumber: 4, reasons: 1 },
      { lineNumber: 5, reasons: 1 },
      { lineNumber: 6, reasons: 1 },
      { lineNumber: 7, reasons: 1 },
      { lineNumber: 8, reasons: 1 },
      { lineNumber: 9, reasons: 1 },
      { lineNumber: 11, reasons: 1 },
    ]);
    expect(result.dataQuality.quarantinedRows[0]?.reasons[0]).toBeTruthy();
    expect(result.dataQuality.issueCountsByReason).toMatchObject({
      INVALID_AMOUNT: 2,
      INVALID_COLUMN_COUNT: 2,
      INVALID_CURRENCY: 1,
      INVALID_STATUS: 1,
      INVALID_TIMESTAMP: 1,
      MISSING_ACCOUNT_ID: 1,
    });
  });

  test("parses a valid pre-1970 ISO timestamp without throwing", () => {
    const csv = [
      REQUIRED_HEADER,
      "evt-pre-epoch,1969-12-31T23:59:59Z,acct-1,card,12.5,usd,completed,US",
    ].join("\n");

    const result = parseTransactionsCsv(csv);

    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      eventId: "evt-pre-epoch",
      timestamp: "1969-12-31T23:59:59Z",
      timestampMs: -1000,
    });
    expect(result.dataQuality.quarantinedCount).toBe(0);
  });

  test("rejects oversized CSV exceeding maxBytes or maxRows", () => {
    const oversizedCsv = "a".repeat(5 * 1024 * 1024 + 1);

    expect(() => {
      parseTransactionsCsv(oversizedCsv);
    }).toThrow(
      expect.objectContaining({
        code: "FILE_TOO_LARGE",
      }),
    );

    const rowCountCsv = [
      REQUIRED_HEADER,
      ...Array.from({ length: 20_001 }, (value, index) => {
        return [
          `evt-${String(index + 1)}`,
          "2026-01-02T03:04:05.000Z",
          `acct-${String(index + 1)}`,
          "card",
          "12.5",
          "usd",
          "completed",
          "US",
        ].join(",");
      }),
    ].join("\n");

    expect(() => {
      parseTransactionsCsv(rowCountCsv);
    }).toThrow(
      expect.objectContaining({
        code: "TOO_MANY_ROWS",
      }),
    );
  });
});
