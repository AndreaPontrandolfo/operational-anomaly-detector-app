import { describe, expect, test } from "vitest";
import { generateDeterministicSynthesis } from "@/engine/generateDeterministicSynthesis";
import { DEFAULT_THRESHOLDS, type SynthesisContent } from "@/engine/schemas";
import {
  type SynthesisContext,
  verifySynthesis,
} from "@/engine/verifySynthesis";
import type { SynthesisProvider } from "./createGeminiSynthesisProvider";
import { runSynthesisPipeline } from "./runSynthesisPipeline";
import { SynthesisFormatError } from "./SynthesisFormatError";

const context: SynthesisContext = {
  anomalies: [],
  dataQuality: {
    detectedHeaders: ["event_id"],
    issueCountsByReason: {},
    mappedAliases: {},
    quarantinedCount: 0,
    quarantinedRows: [],
    totalRows: 4,
    validRows: 4,
  },
  runName: "Clean baseline",
  thresholds: DEFAULT_THRESHOLDS,
};

const failingContent: SynthesisContent = {
  data_limitations: ["No rows were quarantined."],
  hypotheses: [],
  measured_facts: [
    {
      anomaly_ids: ["ANM-999"],
      statement: "99999 events were caused by fraud.",
    },
  ],
};

const providerWith = (
  generate: SynthesisProvider["generate"],
): SynthesisProvider => {
  return {
    generate,
    model: "gemini-2.5-flash",
    name: "gemini",
  };
};

describe("runSynthesisPipeline", () => {
  test("uses Demo Mode when forced or when no provider is configured", async () => {
    let calls = 0;
    const provider = providerWith(() => {
      calls = calls + 1;

      return Promise.resolve(generateDeterministicSynthesis(context));
    });
    const expectedContent = generateDeterministicSynthesis(context);

    const forced = await runSynthesisPipeline({
      context,
      forceDemo: true,
      provider,
    });
    const missingProvider = await runSynthesisPipeline({
      context,
      forceDemo: false,
      provider: null,
    });

    expect(calls).toBe(0);
    expect(forced.stale).toBeFalsy();
    expect(forced.content).toStrictEqual(expectedContent);
    expect(forced.audit).toMatchObject({
      attempts: 1,
      mode: "demo",
      verifierPassed: true,
      violationsCaught: [],
    });
    expect(forced.audit.fallbackReason).toBeUndefined();
    expect(missingProvider.audit).toMatchObject({
      attempts: 1,
      mode: "demo",
      verifierPassed: true,
    });
    expect(missingProvider.content).toStrictEqual(expectedContent);
  });

  test("accepts valid provider output on the first attempt", async () => {
    const content = generateDeterministicSynthesis(context);
    let calls = 0;
    const result = await runSynthesisPipeline({
      context,
      forceDemo: false,
      provider: providerWith(() => {
        calls = calls + 1;

        return Promise.resolve(content);
      }),
    });

    expect(calls).toBe(1);
    expect(result.content).toStrictEqual(content);
    expect(result.audit).toMatchObject({
      attempts: 1,
      mode: "gemini",
      model: "gemini-2.5-flash",
      provider: "gemini",
      verifierPassed: true,
      violationsCaught: [],
    });
    expect(result.audit.fallbackReason).toBeUndefined();
  });

  test("retries once with the exact verification violations and keeps them in the audit", async () => {
    const repaired = generateDeterministicSynthesis(context);
    const expectedViolations = verifySynthesis(
      failingContent,
      context,
    ).violations;
    const seen: unknown[] = [];
    const result = await runSynthesisPipeline({
      context,
      forceDemo: false,
      provider: providerWith((synthesisContext, retryErrors) => {
        seen.push(retryErrors);

        if (synthesisContext.runName !== context.runName) {
          return Promise.resolve(failingContent);
        }

        return Promise.resolve(seen.length === 1 ? failingContent : repaired);
      }),
    });

    expect(expectedViolations.length).toBeGreaterThan(0);
    expect(seen).toStrictEqual([undefined, expectedViolations]);
    expect(result.content).toStrictEqual(repaired);
    expect(result.audit).toMatchObject({
      attempts: 2,
      mode: "gemini",
      verifierPassed: true,
      violationsCaught: expectedViolations,
    });
  });

  test("falls back to deterministic synthesis when the retry also fails verification", async () => {
    let calls = 0;
    const result = await runSynthesisPipeline({
      context,
      forceDemo: false,
      provider: providerWith(() => {
        calls = calls + 1;

        return Promise.resolve(failingContent);
      }),
    });

    expect(calls).toBe(2);
    expect(result.content).toStrictEqual(
      generateDeterministicSynthesis(context),
    );
    expect(result.audit.mode).toBe("fallback");
    expect(result.audit.attempts).toBe(2);
    expect(result.audit.verifierPassed).toBeTruthy();
    expect(result.audit.fallbackReason).toStrictEqual(expect.any(String));
    expect(result.audit.fallbackReason?.length).toBeGreaterThan(0);
    expect(result.audit.violationsCaught.length).toBeGreaterThan(0);
  });

  test("falls back when the provider throws a timeout or network error", async () => {
    let calls = 0;
    const result = await runSynthesisPipeline({
      context,
      forceDemo: false,
      provider: providerWith(() => {
        calls = calls + 1;

        return Promise.reject(new Error("timeout while calling Gemini"));
      }),
    });

    expect(calls).toBe(1);
    expect(result.content).toStrictEqual(
      generateDeterministicSynthesis(context),
    );
    expect(result.audit.mode).toBe("fallback");
    expect(result.audit.verifierPassed).toBeTruthy();
    expect(result.audit.fallbackReason).toContain(
      "timeout while calling Gemini",
    );
  });

  test("retries once after invalid JSON and accepts the repaired output", async () => {
    const repaired = generateDeterministicSynthesis(context);
    const formatError = new SynthesisFormatError(
      "Gemini returned invalid JSON.",
    );
    const seen: unknown[] = [];
    const result = await runSynthesisPipeline({
      context,
      forceDemo: false,
      provider: providerWith((synthesisContext, retryErrors) => {
        seen.push(retryErrors);

        if (synthesisContext.runName !== context.runName) {
          return Promise.reject(formatError);
        }

        if (seen.length === 1) {
          return Promise.reject(formatError);
        }

        return Promise.resolve(repaired);
      }),
    });

    expect(seen).toStrictEqual([
      undefined,
      [
        expect.objectContaining({
          code: "INVALID_RESPONSE_FORMAT",
          field: "content",
          message: "Gemini returned invalid JSON.",
        }),
      ],
    ]);
    expect(result.content).toStrictEqual(repaired);
    expect(result.audit).toMatchObject({
      attempts: 2,
      mode: "gemini",
      verifierPassed: true,
      violationsCaught: [
        expect.objectContaining({
          code: "INVALID_RESPONSE_FORMAT",
          field: "content",
          message: "Gemini returned invalid JSON.",
        }),
      ],
    });
  });

  test("falls back when both Gemini responses are invalid JSON", async () => {
    let calls = 0;
    const result = await runSynthesisPipeline({
      context,
      forceDemo: false,
      provider: providerWith(() => {
        calls = calls + 1;

        return Promise.reject(
          new SynthesisFormatError("Gemini returned invalid JSON."),
        );
      }),
    });

    expect(calls).toBe(2);
    expect(result.content).toStrictEqual(
      generateDeterministicSynthesis(context),
    );
    expect(result.audit.mode).toBe("fallback");
    expect(result.audit.attempts).toBe(2);
    expect(result.audit.verifierPassed).toBeTruthy();
    expect(result.audit.fallbackReason).toContain(
      "Gemini returned invalid JSON.",
    );
    expect(result.audit.violationsCaught).toStrictEqual([
      expect.objectContaining({
        code: "INVALID_RESPONSE_FORMAT",
        field: "content",
        message: "Gemini returned invalid JSON.",
      }),
    ]);
  });
});
