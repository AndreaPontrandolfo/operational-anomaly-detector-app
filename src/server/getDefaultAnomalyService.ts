import {
  type AnomalyService,
  createAnomalyService,
} from "./createAnomalyService";
import {
  createGeminiSynthesisProvider,
  type SynthesisProvider,
} from "./createGeminiSynthesisProvider";
import { createRunStore } from "./createRunStore";
import { createSettingsStore } from "./createSettingsStore";
import { getServerEnv, type ServerEnv } from "./getServerEnv";

let singleton: AnomalyService | undefined;

const createProvider = (env: ServerEnv): SynthesisProvider | null => {
  if (
    !env.isGeminiConfigured ||
    env.demoMode === "true" ||
    env.geminiApiKey === undefined
  ) {
    return null;
  }

  return createGeminiSynthesisProvider({
    apiKey: env.geminiApiKey,
    model: env.geminiModel,
  });
};

export const getDefaultAnomalyService = (): AnomalyService => {
  if (singleton === undefined) {
    const env = getServerEnv();

    singleton = createAnomalyService({
      env,
      provider: createProvider(env),
      settingsStore: createSettingsStore(),
      store: createRunStore(),
    });
  }

  return singleton;
};
