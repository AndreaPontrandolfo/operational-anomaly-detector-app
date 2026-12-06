import { generateDeterministicSynthesis } from "./generateDeterministicSynthesis";
import {
  type HallucinationSimulationResult,
  HallucinationSimulationResultSchema,
  type SynthesisContent,
} from "./schemas";
import { type SynthesisContext, verifySynthesis } from "./verifySynthesis";

const buildSimulatedContent = (): SynthesisContent => {
  return {
    data_limitations: [],
    hypotheses: [
      {
        hypothesis: "ANM-999 is an invented reference.",
        related_anomaly_ids: ["ANM-999"],
        suggested_check: "Discard this simulated check.",
      },
    ],
    measured_facts: [
      {
        anomaly_ids: ["ANM-999"],
        statement:
          "ANM-999 recorded 947 events and was likely caused by a fraudulent attack.",
      },
    ],
  };
};

export const runHallucinationSimulation = (
  context: SynthesisContext,
): HallucinationSimulationResult => {
  const simulatedContent = buildSimulatedContent();
  const verification = verifySynthesis(simulatedContent, context);
  const fallbackContent = generateDeterministicSynthesis(context);
  const fallbackVerification = verifySynthesis(fallbackContent, context);

  return HallucinationSimulationResultSchema.parse({
    caughtViolations: verification.violations,
    fallbackContent,
    fallbackVerified: fallbackVerification.passed,
    simulatedPayload: simulatedContent,
  });
};
