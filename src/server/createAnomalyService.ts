import { randomUUID } from "node:crypto";
import { computeHistoricOverview } from "@/engine/computeHistoricOverview";
import { computeTimelineBuckets } from "@/engine/computeTimelineBuckets";
import { detectAnomalies } from "@/engine/detectAnomalies";
import { parseTransactionsCsv } from "@/engine/parseTransactionsCsv";
import {
  type AnalysisRun,
  AnalysisRunSchema,
  type HistoricOverview,
  type RuleThresholds,
  type RunSummary,
  type TriageStatus,
} from "@/engine/schemas";
import type { SynthesisProvider } from "./createGeminiSynthesisProvider";
import type { RunStore } from "./createRunStore";
import type { SettingsStore } from "./createSettingsStore";
import type { ServerEnv } from "./getServerEnv";
import { loadSampleCsv } from "./loadSampleCsv";
import { runSynthesisPipeline } from "./runSynthesisPipeline";
import { SAMPLE_DATASETS, type SampleDatasetMeta } from "./sampleDatasets";

export interface AppBootstrap {
  activeRun: AnalysisRun | null;
  aiConfig: {
    hasApiKey: boolean;
    mode: "demo" | "gemini";
    model: string;
  };
  runs: RunSummary[];
  samples: readonly SampleDatasetMeta[];
}

interface AnalyzeCsvInput {
  csvText: string;
  fileName: string;
}

interface UpdateTriageInput {
  anomalyId: string;
  note: string;
  runId: string;
  status: TriageStatus;
}

export interface AnomalyService {
  analyzeCsv: (input: AnalyzeCsvInput) => Promise<AnalysisRun>;
  analyzeSample: (sampleId: SampleDatasetMeta["id"]) => Promise<AnalysisRun>;
  deleteRun: (runId: string) => Promise<boolean>;
  getBootstrap: () => Promise<AppBootstrap>;
  getHistoricOverview: () => Promise<HistoricOverview>;
  getRun: (runId: string) => Promise<AnalysisRun | null>;
  getSettings: () => Promise<RuleThresholds>;
  updateSettings: (thresholds: RuleThresholds) => Promise<RuleThresholds>;
  updateTriage: (input: UpdateTriageInput) => Promise<AnalysisRun>;
}

interface AnomalyServiceDependencies {
  env: ServerEnv;
  provider: SynthesisProvider | null;
  settingsStore: SettingsStore;
  store: RunStore;
}

interface CreateRunInput {
  csvText: string;
  name: string;
  sampleId?: SampleDatasetMeta["id"];
  source: AnalysisRun["source"];
}

const timestamp = (): string => new Date().toISOString();

const saveValidated = async (
  store: RunStore,
  run: AnalysisRun,
): Promise<AnalysisRun> => {
  const stored = AnalysisRunSchema.parse(run);

  await store.saveRun(stored);

  return stored;
};

const requireRun = async (
  store: RunStore,
  runId: string,
): Promise<AnalysisRun> => {
  const run = await store.getRun(runId);

  if (run === null) {
    throw new Error(`Run "${runId}" was not found.`);
  }

  return run;
};

const createRunFromCsv = async (
  deps: AnomalyServiceDependencies,
  input: CreateRunInput,
): Promise<AnalysisRun> => {
  const parsed = parseTransactionsCsv(input.csvText);
  const thresholds = await deps.settingsStore.getThresholds();
  const anomalies = detectAnomalies(parsed.transactions, thresholds);
  const timelineBuckets = computeTimelineBuckets(
    parsed.transactions,
    anomalies,
  );
  const createdAt = timestamp();
  const synthesis = await runSynthesisPipeline({
    context: {
      anomalies,
      dataQuality: parsed.dataQuality,
      runName: input.name,
      thresholds,
    },
    forceDemo: deps.env.demoMode === "true",
    provider: deps.provider,
  });
  const draft: AnalysisRun = {
    anomalies,
    createdAt,
    dataQuality: parsed.dataQuality,
    id: randomUUID(),
    name: input.name,
    rawCsv: input.csvText,
    source: input.source,
    synthesis,
    thresholds,
    timelineBuckets,
    triage: {},
    updatedAt: createdAt,
  };

  if (input.sampleId !== undefined) {
    draft.sampleId = input.sampleId;
  }

  return saveValidated(deps.store, draft);
};

const analyzeCsv = async (
  deps: AnomalyServiceDependencies,
  input: AnalyzeCsvInput,
): Promise<AnalysisRun> => {
  return createRunFromCsv(deps, {
    csvText: input.csvText,
    name: input.fileName,
    source: "upload",
  });
};

const analyzeSample = async (
  deps: AnomalyServiceDependencies,
  sampleId: SampleDatasetMeta["id"],
): Promise<AnalysisRun> => {
  const loaded = await loadSampleCsv(sampleId);
  const dataset = SAMPLE_DATASETS.find((item) => item.id === sampleId);

  return createRunFromCsv(deps, {
    csvText: loaded.csvText,
    name: dataset === undefined ? loaded.fileName : dataset.label,
    sampleId,
    source: "sample",
  });
};

const getBootstrap = async (
  deps: AnomalyServiceDependencies,
): Promise<AppBootstrap> => {
  const runs = await deps.store.listRuns();
  const latestRun = runs[0];
  const activeRun =
    latestRun === undefined ? null : await deps.store.getRun(latestRun.id);

  return {
    activeRun,
    aiConfig: {
      hasApiKey: deps.env.isGeminiConfigured,
      mode: deps.provider === null ? "demo" : "gemini",
      model: deps.env.geminiModel,
    },
    runs,
    samples: SAMPLE_DATASETS,
  };
};

const getHistoricOverview = async (
  deps: AnomalyServiceDependencies,
): Promise<HistoricOverview> => {
  return computeHistoricOverview(await deps.store.listFullRuns());
};

const getRun = async (
  deps: AnomalyServiceDependencies,
  runId: string,
): Promise<AnalysisRun | null> => {
  return deps.store.getRun(runId);
};

const getSettings = async (
  deps: AnomalyServiceDependencies,
): Promise<RuleThresholds> => {
  return deps.settingsStore.getThresholds();
};

const updateSettings = async (
  deps: AnomalyServiceDependencies,
  thresholds: RuleThresholds,
): Promise<RuleThresholds> => {
  return deps.settingsStore.saveThresholds(thresholds);
};

const updateTriage = async (
  deps: AnomalyServiceDependencies,
  input: UpdateTriageInput,
): Promise<AnalysisRun> => {
  const run = await requireRun(deps.store, input.runId);
  const anomaly = run.anomalies.find((item) => item.id === input.anomalyId);

  if (anomaly === undefined) {
    throw new Error(
      `Anomaly "${input.anomalyId}" was not found in run "${input.runId}".`,
    );
  }

  const updatedAt = timestamp();

  return saveValidated(deps.store, {
    ...run,
    triage: {
      ...run.triage,
      [input.anomalyId]: {
        note: input.note,
        status: input.status,
        updatedAt,
      },
    },
    updatedAt,
  });
};

const deleteRun = async (
  deps: AnomalyServiceDependencies,
  runId: string,
): Promise<boolean> => {
  return deps.store.deleteRun(runId);
};

export const createAnomalyService = (
  deps: AnomalyServiceDependencies,
): AnomalyService => {
  return {
    analyzeCsv: async (input) => analyzeCsv(deps, input),
    analyzeSample: async (sampleId) => analyzeSample(deps, sampleId),
    deleteRun: async (runId) => deleteRun(deps, runId),
    getBootstrap: async () => getBootstrap(deps),
    getHistoricOverview: async () => getHistoricOverview(deps),
    getRun: async (runId) => getRun(deps, runId),
    getSettings: async () => getSettings(deps),
    updateSettings: async (thresholds) => updateSettings(deps, thresholds),
    updateTriage: async (input) => updateTriage(deps, input),
  };
};
