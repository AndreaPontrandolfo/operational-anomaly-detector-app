import { describe, expect, test } from "vitest";
import { reportFileBase } from "./reportFileBase";

describe("reportFileBase", () => {
  test("slugifies a run name", () => {
    expect(reportFileBase("Corrupted Feed")).toBe("corrupted-feed");
  });

  test("falls back when the name has no filename characters", () => {
    expect(reportFileBase("   ---   ")).toBe("anomaly-report");
  });

  test("caps the filename at 80 characters", () => {
    expect(reportFileBase("a".repeat(120))).toHaveLength(80);
  });
});
