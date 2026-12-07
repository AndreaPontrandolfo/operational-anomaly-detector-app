import { expect, type Page, test } from "@playwright/test";

const runIdPattern = /\/runs\/([0-9a-f-]{36})$/;

const presetButtonIndex = {
  "Clean Baseline": 0,
  "Incident Burst": 1,
  "Corrupted Feed": 2,
} as const;

type PresetLabel = keyof typeof presetButtonIndex;

const readRunId = (url: string): string => {
  const match = runIdPattern.exec(new URL(url).pathname);

  if (match?.[1] === undefined) {
    throw new Error(`Expected a run id in ${url}.`);
  }

  return match[1];
};

const runPreset = async (
  page: Page,
  presetLabel: PresetLabel,
): Promise<string> => {
  await page.goto("/");
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "New Analysis" })
    .click();
  await expect(
    page.getByRole("heading", { name: "New Analysis" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Run analysis" })
    .nth(presetButtonIndex[presetLabel])
    .click();
  await expect(page).toHaveURL(runIdPattern);

  return readRunId(page.url());
};

const expectLatestHistoryRow = async (
  page: Page,
  runId: string,
  presetLabel: PresetLabel,
): Promise<void> => {
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "History" })
    .click();
  await expect(page).toHaveURL(/\/history$/);

  const firstRow = page.getByRole("row").nth(1);

  await expect(firstRow).toContainText(runId);
  await expect(firstRow).toContainText(presetLabel);
};

test.describe("smoke", () => {
  test("runs a preset and shows it first in history", async ({ page }) => {
    const runId = await runPreset(page, "Incident Burst");

    await expect(
      page.getByRole("heading", { name: "Verified Facts" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "AI Synthesis" }),
    ).toBeVisible();
    await expect(page.getByText("Demo Mode", { exact: true })).toBeVisible();
    await expect(
      page.getByText("No verified facts were recorded."),
    ).toHaveCount(0);
    await expect(page.getByText("No hypotheses were returned.")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Anomalies", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("cell", { name: "ANM-001", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("No anomalies were flagged in this run."),
    ).toHaveCount(0);

    await expectLatestHistoryRow(page, runId, "Incident Burst");
  });

  test("saves human triage on the anomaly detail page", async ({ page }) => {
    const runId = await runPreset(page, "Incident Burst");

    await page.getByRole("cell", { name: "ANM-001", exact: true }).click();
    await expect(page).toHaveURL(
      new RegExp(`/runs/${runId}/anomalies/ANM-001$`),
    );
    await expect(
      page.getByRole("heading", { name: "Human Triage" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Evidence Rows" }),
    ).toBeVisible();

    const triageStatus = page.getByRole("combobox", { name: "Triage status" });

    await triageStatus.click();
    await page.getByRole("option", { name: "Confirmed", exact: true }).click();
    await page.getByRole("button", { name: "Save Triage" }).click();
    await expect(page.getByText("Triage updated")).toBeVisible();
    await expect(page.getByText("Status updated to Confirmed.")).toBeVisible();

    await page.reload();
    await expect(triageStatus).toHaveValue("Confirmed");
  });

  test("deletes a run from history", async ({ page }) => {
    const runId = await runPreset(page, "Clean Baseline");

    await expectLatestHistoryRow(page, runId, "Clean Baseline");
    await page
      .getByRole("row")
      .nth(1)
      .getByRole("button", { name: "Delete Clean Baseline" })
      .click();
    await expect(page.getByRole("link", { name: runId })).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole("table")).toBeVisible();
    await expect(page.getByRole("link", { name: runId })).toHaveCount(0);
  });
});
