import { GoogleGenAI, type Schema, Type } from "@google/genai";
import {
  type Anomaly,
  type DataQualityReport,
  type RuleThresholds,
  type SynthesisContent,
  SynthesisContentSchema,
  type VerificationViolation,
} from "@/engine/schemas";
import type { SynthesisContext } from "@/engine/verifySynthesis";
import { SynthesisFormatError } from "./SynthesisFormatError";

export interface SynthesisProvider {
  generate: (
    context: SynthesisContext,
    retryErrors?: readonly VerificationViolation[],
  ) => Promise<SynthesisContent>;
  readonly model?: string;
  readonly name: string;
}

const defaultTimeoutMs = 15_000;
const maxAnomaliesInPrompt = 50;
const synthesisTemperature = 0.2;

const severityRank: Record<Anomaly["severity"], number> = {
  high: 0,
  low: 2,
  medium: 1,
};

const stringSchema = { type: Type.STRING } satisfies Schema;

const stringArraySchema = {
  items: stringSchema,
  type: Type.ARRAY,
} satisfies Schema;

const synthesisResponseSchema = {
  properties: {
    data_limitations: stringArraySchema,
    hypotheses: {
      items: {
        properties: {
          hypothesis: stringSchema,
          related_anomaly_ids: stringArraySchema,
          suggested_check: stringSchema,
        },
        required: ["hypothesis", "related_anomaly_ids", "suggested_check"],
        type: Type.OBJECT,
      },
      type: Type.ARRAY,
    },
    measured_facts: {
      items: {
        properties: {
          anomaly_ids: stringArraySchema,
          statement: stringSchema,
        },
        required: ["anomaly_ids", "statement"],
        type: Type.OBJECT,
      },
      type: Type.ARRAY,
    },
  },
  required: ["data_limitations", "hypotheses", "measured_facts"],
  type: Type.OBJECT,
} satisfies Schema;

interface PromptAnomaly {
  id: string;
  rule: Anomaly["rule"];
  severity: Anomaly["severity"];
  measuredValue: number;
  thresholdValue: number;
  unit: string;
  accountId: string;
  rowNumbers: readonly number[];
  eventCount: number;
  timestampStart: string;
  timestampEnd: string;
}

interface GeminiPromptPayload {
  anomalies: PromptAnomaly[];
  dataQuality: Pick<
    DataQualityReport,
    "issueCountsByReason" | "malformedCount" | "totalRows" | "validRows"
  >;
  runName: string;
  thresholds: RuleThresholds;
}

const toPromptAnomaly = (anomaly: Anomaly): PromptAnomaly => {
  return {
    accountId: anomaly.accountId,
    eventCount: anomaly.eventIds.length,
    id: anomaly.id,
    measuredValue: anomaly.measuredValue,
    rowNumbers: anomaly.rowNumbers,
    rule: anomaly.rule,
    severity: anomaly.severity,
    thresholdValue: anomaly.thresholdValue,
    timestampEnd: anomaly.timestampEnd,
    timestampStart: anomaly.timestampStart,
    unit: anomaly.unit,
  };
};

const selectPromptAnomalies = (
  anomalies: readonly Anomaly[],
): PromptAnomaly[] => {
  return [...anomalies]
    .toSorted((left, right) => {
      const bySeverity =
        severityRank[left.severity] - severityRank[right.severity];

      if (bySeverity !== 0) {
        return bySeverity;
      }

      if (left.measuredValue !== right.measuredValue) {
        return right.measuredValue - left.measuredValue;
      }

      return left.id.localeCompare(right.id);
    })
    .slice(0, maxAnomaliesInPrompt)
    .map((anomaly) => toPromptAnomaly(anomaly));
};

const buildPromptPayload = (context: SynthesisContext): GeminiPromptPayload => {
  return {
    anomalies: selectPromptAnomalies(context.anomalies),
    dataQuality: {
      issueCountsByReason: context.dataQuality.issueCountsByReason,
      malformedCount: context.dataQuality.malformedCount,
      totalRows: context.dataQuality.totalRows,
      validRows: context.dataQuality.validRows,
    },
    runName: context.runName,
    thresholds: context.thresholds,
  };
};

const buildContents = (
  context: SynthesisContext,
  retryErrors: readonly VerificationViolation[] | undefined,
): string => {
  const payload = buildPromptPayload(context);
  const lines = [
    "Write an operational anomaly synthesis as JSON matching the response schema.",
    "Use only the structured run JSON below. Do not use raw CSV and do not invent counts, amounts, or anomaly ids.",
    "Keep measured_facts descriptive and concise. Do not repeat configured threshold lists or enumerate malformed-row reasons in measured_facts.",
    "Put causal or speculative language only in hypotheses, grouped by pattern rather than repeating the same hypothesis per anomaly.",
    "Make hypotheses and suggested checks concrete to this run by referencing relevant accountIds, currencies, or time windows from the JSON instead of generic advice.",
    "If malformedCount is greater than zero, include one concise malformed-rows summary fact in measured_facts (with empty anomaly_ids) and mention the excluded malformed rows in data_limitations.",
    `The run contains ${String(context.anomalies.length)} anomalies. The anomalies array includes the top ${String(payload.anomalies.length)} by severity, and dataQuality totals stay complete.`,
    JSON.stringify(payload),
  ];

  if (retryErrors !== undefined && retryErrors.length > 0) {
    lines.push(
      "The previous response was rejected. Fix these issues exactly:",
      JSON.stringify(retryErrors),
    );
  }

  return lines.join("\n");
};

const formatErrorDetail = (error: unknown, fallback: string): string => {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.trim();
  }

  return fallback;
};

const parseSynthesisResponse = (text: string | undefined): SynthesisContent => {
  if (text === undefined || text.trim().length === 0) {
    throw new SynthesisFormatError(
      "Gemini returned an empty synthesis response.",
    );
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new SynthesisFormatError(
      `Gemini returned invalid JSON: ${formatErrorDetail(error, "Invalid JSON.")}`,
    );
  }

  try {
    return SynthesisContentSchema.parse(parsed);
  } catch (error) {
    throw new SynthesisFormatError(
      `Gemini synthesis did not match the schema: ${formatErrorDetail(error, "Schema validation failed.")}`,
    );
  }
};

interface GeminiSynthesisProviderConfig {
  apiKey: string;
  model: string;
  timeoutMs?: number;
}

export const createGeminiSynthesisProvider = (
  config: GeminiSynthesisProviderConfig,
): SynthesisProvider => {
  const client = new GoogleGenAI({ apiKey: config.apiKey });
  const timeoutMs = config.timeoutMs ?? defaultTimeoutMs;

  return {
    generate: async (context, retryErrors) => {
      const response = await client.models.generateContent({
        config: {
          abortSignal: AbortSignal.timeout(timeoutMs),
          responseMimeType: "application/json",
          responseSchema: synthesisResponseSchema,
          temperature: synthesisTemperature,
        },
        contents: buildContents(context, retryErrors),
        model: config.model,
      });

      return parseSynthesisResponse(response.text);
    },
    model: config.model,
    name: "gemini",
  };
};
