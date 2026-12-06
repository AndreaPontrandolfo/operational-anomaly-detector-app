import { describe, expect, test } from "vitest";
import { getServerEnv } from "./getServerEnv";

describe("getServerEnv", () => {
  test("defaults to gemini-2.5-flash, auto demo mode, and an unconfigured key", () => {
    expect(getServerEnv({})).toStrictEqual({
      demoMode: "auto",
      geminiApiKey: undefined,
      geminiModel: "gemini-2.5-flash",
      isGeminiConfigured: false,
    });
  });

  test("treats an empty or whitespace GEMINI_API_KEY as unset", () => {
    expect(getServerEnv({ GEMINI_API_KEY: "" })).toStrictEqual({
      demoMode: "auto",
      geminiApiKey: undefined,
      geminiModel: "gemini-2.5-flash",
      isGeminiConfigured: false,
    });
    expect(
      getServerEnv({ GEMINI_API_KEY: "   " }).geminiApiKey,
    ).toBeUndefined();
    expect(
      getServerEnv({ GEMINI_API_KEY: " \n " }).isGeminiConfigured,
    ).toBeFalsy();
  });

  test("parses DEMO_MODE=true and a configured key", () => {
    expect(
      getServerEnv({
        DEMO_MODE: "true",
        GEMINI_API_KEY: " test-key ",
        GEMINI_MODEL: " gemini-2.5-pro ",
      }),
    ).toStrictEqual({
      demoMode: "true",
      geminiApiKey: "test-key",
      geminiModel: "gemini-2.5-pro",
      isGeminiConfigured: true,
    });
  });
});
