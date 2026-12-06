import { access, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import {
  type AnalysisRun,
  DEFAULT_THRESHOLDS,
  type TriageStatus,
} from "@/engine/schemas";
import { createRunStore } from "./createRunStore";

const directories: string[] = [];

interface RunFixtureOverrides {
  triage?: AnalysisRun["triage"];
  updatedAt: string;
}

const createDirectory = async (): Promise<string> => {
  const directory = await mkdtemp(path.join(tmpdir(), "nurtigo-runs-"));

  directories.push(directory);

  return directory;
};

const buildRun = (id: string, overrides: RunFixtureOverrides): AnalysisRun => {
  return {
    anomalies: [
      {
        accountId: "ACC-1001",
        eventIds: ["EVT-1"],
        evidenceRows: [],
        fingerprint: "fp-ANM-001",
        id: "ANM-001",
        measuredValue: 12_000,
        metadata: {},
        rowNumbers: [2],
        rule: "ABNORMAL_TRANSACTION",
        severity: "high",
        summary: "Amount exceeded the hard cap.",
        thresholdValue: 10_000,
        timestampEnd: "2026-06-01T00:00:00.000Z",
        timestampStart: "2026-06-01T00:00:00.000Z",
        title: "Abnormal transaction",
        unit: "USD",
      },
    ],
    createdAt: "2026-06-01T00:00:00.000Z",
    dataQuality: {
      detectedHeaders: ["event_id"],
      issueCountsByReason: {},
      mappedAliases: {},
      quarantinedCount: 0,
      quarantinedRows: [],
      totalRows: 2,
      validRows: 2,
    },
    id,
    name: `Run ${id}`,
    rawCsv: "event_id,timestamp\nEVT-1,2026-06-01T00:00:00.000Z\n",
    source: "upload",
    synthesis: {
      audit: {
        attempts: 1,
        generatedAt: "2026-06-01T00:00:00.000Z",
        mode: "demo",
        provider: "deterministic",
        verifierPassed: true,
        violationsCaught: [],
      },
      content: {
        data_limitations: ["0 rows were quarantined for the run."],
        hypotheses: [
          {
            hypothesis: "No configured rule threshold was crossed in this run.",
            related_anomaly_ids: [],
            suggested_check: "Confirm the sample window.",
          },
        ],
        measured_facts: [
          {
            anomaly_ids: ["ANM-001"],
            statement: "Detected 1 anomaly.",
          },
        ],
      },
      stale: false,
    },
    thresholds: DEFAULT_THRESHOLDS,
    timelineBuckets: [],
    triage: overrides.triage ?? {},
    updatedAt: overrides.updatedAt,
  };
};

const triage = (status: TriageStatus): AnalysisRun["triage"][string] => {
  return {
    note: "",
    status,
    updatedAt: "2026-06-02T00:00:00.000Z",
  };
};

describe("createRunStore", () => {
  afterEach(async () => {
    await Promise.all(
      directories.splice(0).map(async (directory) => {
        await rm(directory, { force: true, recursive: true });
      }),
    );
  });

  test("saves, reads, lists newest updatedAt first, and deletes a run", async () => {
    const directory = await createDirectory();
    const store = createRunStore(directory);
    const older = buildRun("11111111-1111-4111-8111-111111111111", {
      triage: { "ANM-001": triage("false_positive") },
      updatedAt: "2026-06-01T00:00:00.000Z",
    });
    const newer = buildRun("22222222-2222-4222-8222-222222222222", {
      triage: { "ANM-001": triage("confirmed") },
      updatedAt: "2026-06-03T00:00:00.000Z",
    });

    await store.saveRun(older);
    await store.saveRun(newer);

    await expect(store.getRun(newer.id)).resolves.toStrictEqual(newer);
    await expect(store.listRuns()).resolves.toStrictEqual([
      {
        aiMode: "demo",
        anomalyCount: 1,
        createdAt: newer.createdAt,
        falsePositiveRate: 0,
        id: newer.id,
        name: newer.name,
        quarantinedCount: 0,
        source: "upload",
        totalRows: 2,
        updatedAt: newer.updatedAt,
      },
      {
        aiMode: "demo",
        anomalyCount: 1,
        createdAt: older.createdAt,
        falsePositiveRate: 1,
        id: older.id,
        name: older.name,
        quarantinedCount: 0,
        source: "upload",
        totalRows: 2,
        updatedAt: older.updatedAt,
      },
    ]);

    const files = await readdir(directory);

    expect(files.toSorted()).toStrictEqual(
      [`${newer.id}.json`, `${older.id}.json`].toSorted(),
    );
    await expect(store.deleteRun(older.id)).resolves.toBeTruthy();
    await expect(store.getRun(older.id)).resolves.toBeNull();
    await expect(store.deleteRun(older.id)).resolves.toBeFalsy();
    await expect(
      store.getRun("33333333-3333-4333-8333-333333333333"),
    ).resolves.toBeNull();
  });

  test("skips a corrupted JSON file without crashing listRuns", async () => {
    const directory = await createDirectory();
    const store = createRunStore(directory);
    const run = buildRun("44444444-4444-4444-8444-444444444444", {
      updatedAt: "2026-06-04T00:00:00.000Z",
    });

    await store.saveRun(run);
    await writeFile(path.join(directory, "corrupt.json"), "{not json", "utf8");
    await writeFile(path.join(directory, "truncated.json"), "", "utf8");

    await expect(store.listRuns()).resolves.toStrictEqual([
      expect.objectContaining({
        falsePositiveRate: null,
        id: run.id,
      }),
    ]);
  });

  test("rejects path-traversal and non-UUID ids before touching disk", async () => {
    const directory = await createDirectory();
    const store = createRunStore(directory);
    const escapedPackage = path.join(directory, "..", "package.json.json");
    const escapedPasswd = path.join(
      directory,
      "..",
      "..",
      "etc",
      "passwd.json",
    );

    await expect(store.getRun("../package.json")).rejects.toThrow(
      'Invalid run id "../package.json".',
    );
    await expect(store.deleteRun("../../etc/passwd")).rejects.toThrow(
      'Invalid run id "../../etc/passwd".',
    );
    await expect(
      store.saveRun(
        buildRun("../package.json", { updatedAt: "2026-06-01T00:00:00.000Z" }),
      ),
    ).rejects.toThrow('Invalid run id "../package.json".');
    await expect(readdir(directory)).resolves.toStrictEqual([]);
    await expect(access(escapedPackage)).rejects.toThrow("ENOENT");
    await expect(access(escapedPasswd)).rejects.toThrow("ENOENT");
  });
});
