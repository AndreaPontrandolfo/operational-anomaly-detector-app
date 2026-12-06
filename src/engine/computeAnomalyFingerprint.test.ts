import { describe, expect, test } from "vitest";
import { computeAnomalyFingerprint } from "./computeAnomalyFingerprint";

describe("computeAnomalyFingerprint", () => {
  test("returns a stable dual 32-bit hex digest", () => {
    const input = {
      accountId: "ACC-1001",
      primaryKey: "burst:2026-03-01T10:00:00.000Z",
      rule: "TOO_MANY_EVENTS",
    } as const;

    const first = computeAnomalyFingerprint(input);
    const second = computeAnomalyFingerprint(input);

    expect(first).toBe(second);
    expect(first).toMatch(/^[0-9a-f]{16}$/);
  });

  test("changes when rule, account, or primary key changes", () => {
    const base = computeAnomalyFingerprint({
      accountId: "ACC-1001",
      primaryKey: "id:EVT-1",
      rule: "DUPLICATE_TRANSACTION",
    });

    expect(
      computeAnomalyFingerprint({
        accountId: "ACC-1001",
        primaryKey: "id:EVT-1",
        rule: "ABNORMAL_TRANSACTION",
      }),
    ).not.toBe(base);
    expect(
      computeAnomalyFingerprint({
        accountId: "ACC-1002",
        primaryKey: "id:EVT-1",
        rule: "DUPLICATE_TRANSACTION",
      }),
    ).not.toBe(base);
    expect(
      computeAnomalyFingerprint({
        accountId: "ACC-1001",
        primaryKey: "id:EVT-2",
        rule: "DUPLICATE_TRANSACTION",
      }),
    ).not.toBe(base);
  });
});
