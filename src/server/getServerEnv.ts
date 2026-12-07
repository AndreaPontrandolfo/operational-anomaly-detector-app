const defaultGeminiModel = "gemini-2.5-flash";

export interface ServerEnv {
  databasePath: string | undefined;
  demoMode: "auto" | "true";
  geminiApiKey: string | undefined;
  geminiModel: string;
  isGeminiConfigured: boolean;
}

const readTrimmed = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim() ?? "";

  return trimmed.length === 0 ? undefined : trimmed;
};

const readDemoMode = (value: string | undefined): ServerEnv["demoMode"] => {
  const trimmed = readTrimmed(value);

  if (trimmed === undefined || trimmed === "auto") {
    return "auto";
  }

  if (trimmed === "true") {
    return "true";
  }

  throw new Error(`Invalid DEMO_MODE "${trimmed}". Expected "auto" or "true".`);
};

export const getServerEnv = (
  // Positional so an empty object means an empty env, not "read process.env".
  // eslint-disable-next-line fsecond/prefer-destructured-optionals -- public contract is a positional env object
  rawEnv: NodeJS.ProcessEnv = process.env,
): ServerEnv => {
  const geminiApiKey = readTrimmed(rawEnv.GEMINI_API_KEY);

  return {
    databasePath: readTrimmed(rawEnv.DATABASE_PATH),
    demoMode: readDemoMode(rawEnv.DEMO_MODE),
    geminiApiKey,
    geminiModel: readTrimmed(rawEnv.GEMINI_MODEL) ?? defaultGeminiModel,
    isGeminiConfigured: geminiApiKey !== undefined,
  };
};
