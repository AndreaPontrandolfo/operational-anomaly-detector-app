import { describe, expect, test } from "vitest";
import { getWorkspaceBreadcrumbItems } from "./getWorkspaceBreadcrumbItems";

const runId = "30e52d3c-e4ba-44ce-80e3-901fc9aba779";

describe("getWorkspaceBreadcrumbItems", () => {
  test("labels the home page", () => {
    expect(
      getWorkspaceBreadcrumbItems({ routeId: "/", runId: undefined }),
    ).toStrictEqual([{ label: "Home" }]);
  });

  test("starts the history page at home", () => {
    expect(
      getWorkspaceBreadcrumbItems({ routeId: "/history", runId: undefined }),
    ).toStrictEqual([{ label: "Home", to: "/" }, { label: "History" }]);
  });

  test("links a run overview back through history", () => {
    expect(
      getWorkspaceBreadcrumbItems({
        routeId: "/runs/$runId/",
        runId,
      }),
    ).toStrictEqual([
      { label: "Home", to: "/" },
      { label: "History", to: "/history" },
      { label: runId },
    ]);
  });

  test("links rule thresholds back through the run overview", () => {
    expect(
      getWorkspaceBreadcrumbItems({
        routeId: "/runs/$runId/thresholds",
        runId,
      }),
    ).toStrictEqual([
      { label: "Home", to: "/" },
      { label: "History", to: "/history" },
      { label: runId, to: `/runs/${runId}` },
      { label: "Rule Thresholds" },
    ]);
  });

  test("returns null when a run route has no run id", () => {
    expect(
      getWorkspaceBreadcrumbItems({
        routeId: "/runs/$runId/",
        runId: undefined,
      }),
    ).toBeNull();
  });

  test("returns null for an unknown route", () => {
    expect(
      getWorkspaceBreadcrumbItems({
        routeId: "/missing",
        runId: undefined,
      }),
    ).toBeNull();
  });
});
