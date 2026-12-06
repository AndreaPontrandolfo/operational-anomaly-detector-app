import { randomUUID } from "node:crypto";
import { computeTimelineBuckets } from "@/engine/computeTimelineBuckets";
import { detectAnomalies } from "@/engine/detectAnomalies";
import { parseTransactionsCsv } from "@/engine/parseTransactionsCsv";
import { preserveTriageAcrossRerun } from "@/engine/preserveTriageAcrossRerun";
import { runHallucinationSimulation } from "@/engine/runHallucinationSimulation";
import {
  type AnalysisRun,
  AnalysisRunSchema,
  DEFAULT_THRESHOLDS,
  type HallucinationSimulationResult,
  type RuleThresholds,
  type RunSummary,
  type TriageStatus,
} from "@/engine/schemas";
import type { SynthesisContext } from "@/engine/verifySynthesis";
import type { SynthesisProvider } from "./createGeminiSynthesisProvider";
import type { RunStore } from "./createRunStore";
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

interface RerunThresholdsInput {
  runId: string;
  thresholds: RuleThresholds;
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
  getRun: (runId: string) => Promise<AnalysisRun | null>;
  regenerateSynthesis: (runId: string) => Promise<AnalysisRun>;
  rerunThresholds: (input: RerunThresholdsInput) => Promise<AnalysisRun>;
  simulateHallucination: (
    runId: string,
  ) => Promise<HallucinationSimulationResult>;
  updateTriage: (input: UpdateTriageInput) => Promise<AnalysisRun>;
}

interface AnomalyServiceDependencies {
  env: ServerEnv;
  provider: SynthesisProvider | null;
  store: RunStore;
}

interface CreateRunInput {
  csvText: string;
  name: string;
  sampleId?: SampleDatasetMeta["id"];
  source: AnalysisRun["source"];
}

const timestamp = (): string => new Date().toISOString();

const toSynthesisContext = (run: AnalysisRun): SynthesisContext => {
  return {
    anomalies: run.anomalies,
    dataQuality: run.dataQuality,
    runName: run.name,
    thresholds: run.thresholds,
  };
};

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
  const anomalies = detectAnomalies(parsed.transactions, DEFAULT_THRESHOLDS);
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
      thresholds: DEFAULT_THRESHOLDS,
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
    thresholds: DEFAULT_THRESHOLDS,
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

const getRun = async (
  deps: AnomalyServiceDependencies,
  runId: string,
): Promise<AnalysisRun | null> => {
  return deps.store.getRun(runId);
};

const rerunThresholds = async (
  deps: AnomalyServiceDependencies,
  input: RerunThresholdsInput,
): Promise<AnalysisRun> => {
  const run = await requireRun(deps.store, input.runId);
  const parsed = parseTransactionsCsv(run.rawCsv);
  const anomalies = detectAnomalies(parsed.transactions, input.thresholds);
  const timelineBuckets = computeTimelineBuckets(
    parsed.transactions,
    anomalies,
  );

  return saveValidated(deps.store, {
    ...run,
    anomalies,
    dataQuality: parsed.dataQuality,
    synthesis: {
      ...run.synthesis,
      stale: true,
    },
    thresholds: input.thresholds,
    timelineBuckets,
    triage: preserveTriageAcrossRerun(run.triage, run.anomalies, anomalies),
    updatedAt: timestamp(),
  });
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

const regenerateSynthesis = async (
  deps: AnomalyServiceDependencies,
  runId: string,
): Promise<AnalysisRun> => {
  const run = await requireRun(deps.store, runId);
  const synthesis = await runSynthesisPipeline({
    context: toSynthesisContext(run),
    forceDemo: deps.env.demoMode === "true",
    provider: deps.provider,
  });

  return saveValidated(deps.store, {
    ...run,
    synthesis: {
      ...synthesis,
      stale: false,
    },
    updatedAt: timestamp(),
  });
};

const simulateHallucination = async (
  deps: AnomalyServiceDependencies,
  runId: string,
): Promise<HallucinationSimulationResult> => {
  const run = await requireRun(deps.store, runId);

  return runHallucinationSimulation(toSynthesisContext(run));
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
    getRun: async (runId) => getRun(deps, runId),
    regenerateSynthesis: async (runId) => regenerateSynthesis(deps, runId),
    rerunThresholds: async (input) => rerunThresholds(deps, input),
    simulateHallucination: async (runId) => simulateHallucination(deps, runId),
    updateTriage: async (input) => updateTriage(deps, input),
  };
};
