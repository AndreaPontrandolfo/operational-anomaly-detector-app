import { generateDeterministicSynthesis } from "@/engine/generateDeterministicSynthesis";
import {
  type SynthesisAudit,
  type SynthesisContent,
  type SynthesisRecord,
  SynthesisRecordSchema,
  type VerificationViolation,
} from "@/engine/schemas";
import {
  type SynthesisContext,
  verifySynthesis,
} from "@/engine/verifySynthesis";
import type { SynthesisProvider } from "./createGeminiSynthesisProvider";
import { SynthesisFormatError } from "./SynthesisFormatError";

const deterministicProviderName = "deterministic";

const errorMessage = (error: unknown): string => {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.trim();
  }

  return "Synthesis provider failed.";
};

interface SynthesisRecordInput {
  attempts: number;
  content: SynthesisContent;
  fallbackReason?: string;
  mode: SynthesisAudit["mode"];
  model?: string;
  provider: string;
  verifierPassed: boolean;
  violationsCaught: readonly VerificationViolation[];
}

const buildRecord = (input: SynthesisRecordInput): SynthesisRecord => {
  const audit: SynthesisAudit = {
    attempts: input.attempts,
    generatedAt: new Date().toISOString(),
    mode: input.mode,
    provider: input.provider,
    verifierPassed: input.verifierPassed,
    violationsCaught: [...input.violationsCaught],
  };

  if (input.fallbackReason !== undefined) {
    audit.fallbackReason = input.fallbackReason;
  }

  if (input.model !== undefined) {
    audit.model = input.model;
  }

  return SynthesisRecordSchema.parse({
    audit,
    content: input.content,
    stale: false,
  });
};

interface DeterministicRecordInput {
  attempts: number;
  fallbackReason?: string;
  mode: "demo" | "fallback";
  model?: string;
  provider: string;
  violationsCaught: readonly VerificationViolation[];
}

const verifiedDeterministicRecord = (
  context: SynthesisContext,
  input: DeterministicRecordInput,
): SynthesisRecord => {
  const content = generateDeterministicSynthesis(context);
  const verification = verifySynthesis(content, context);

  return buildRecord({
    attempts: input.attempts,
    content,
    ...(input.fallbackReason === undefined
      ? {}
      : { fallbackReason: input.fallbackReason }),
    mode: input.mode,
    ...(input.model === undefined ? {} : { model: input.model }),
    provider: input.provider,
    verifierPassed: verification.passed,
    violationsCaught: input.violationsCaught,
  });
};

const providerModel = (
  provider: SynthesisProvider,
): { model: string } | Record<string, never> => {
  if (provider.model === undefined || provider.model.trim().length === 0) {
    return {};
  }

  return { model: provider.model };
};

const geminiRecord = (
  provider: SynthesisProvider,
  content: SynthesisContent,
  attempts: number,
  violationsCaught: readonly VerificationViolation[],
): SynthesisRecord => {
  return buildRecord({
    attempts,
    content,
    mode: "gemini",
    ...providerModel(provider),
    provider: provider.name,
    verifierPassed: true,
    violationsCaught,
  });
};

const formatViolation = (
  error: SynthesisFormatError,
): VerificationViolation => {
  return {
    code: "MISSING_ANOMALY_CITATION",
    field: "content",
    message: error.message,
  };
};

const fallbackRecord = (
  context: SynthesisContext,
  provider: SynthesisProvider,
  attempts: number,
  violationsCaught: readonly VerificationViolation[],
  fallbackReason: string,
): SynthesisRecord => {
  return verifiedDeterministicRecord(context, {
    attempts,
    fallbackReason,
    mode: "fallback",
    ...providerModel(provider),
    provider: deterministicProviderName,
    violationsCaught,
  });
};

const retryAfterFormatError = async (
  context: SynthesisContext,
  provider: SynthesisProvider,
  error: SynthesisFormatError,
): Promise<SynthesisRecord> => {
  const formatViolations = [formatViolation(error)];

  try {
    const second = await provider.generate(context, formatViolations);
    const secondVerification = verifySynthesis(second, context);

    if (secondVerification.passed) {
      return geminiRecord(provider, second, 2, formatViolations);
    }

    return fallbackRecord(
      context,
      provider,
      2,
      [...formatViolations, ...secondVerification.violations],
      "Verification failed after 2 attempts.",
    );
  } catch (secondError) {
    return fallbackRecord(
      context,
      provider,
      2,
      formatViolations,
      errorMessage(secondError),
    );
  }
};

const runProvider = async (
  context: SynthesisContext,
  provider: SynthesisProvider,
): Promise<SynthesisRecord> => {
  let first: SynthesisContent;

  try {
    first = await provider.generate(context);
  } catch (error) {
    if (error instanceof SynthesisFormatError) {
      return retryAfterFormatError(context, provider, error);
    }

    return fallbackRecord(context, provider, 1, [], errorMessage(error));
  }

  const firstVerification = verifySynthesis(first, context);

  if (firstVerification.passed) {
    return geminiRecord(provider, first, 1, []);
  }

  try {
    const second = await provider.generate(
      context,
      firstVerification.violations,
    );
    const secondVerification = verifySynthesis(second, context);

    if (secondVerification.passed) {
      return geminiRecord(provider, second, 2, firstVerification.violations);
    }

    return fallbackRecord(
      context,
      provider,
      2,
      [...firstVerification.violations, ...secondVerification.violations],
      "Verification failed after 2 attempts.",
    );
  } catch (error) {
    return fallbackRecord(
      context,
      provider,
      2,
      firstVerification.violations,
      errorMessage(error),
    );
  }
};

interface RunSynthesisPipelineOptions {
  context: SynthesisContext;
  forceDemo: boolean;
  provider: SynthesisProvider | null;
}

export const runSynthesisPipeline = async (
  options: RunSynthesisPipelineOptions,
): Promise<SynthesisRecord> => {
  if (options.forceDemo || options.provider === null) {
    return verifiedDeterministicRecord(options.context, {
      attempts: 1,
      mode: "demo",
      provider: deterministicProviderName,
      violationsCaught: [],
    });
  }

  return runProvider(options.context, options.provider);
};
