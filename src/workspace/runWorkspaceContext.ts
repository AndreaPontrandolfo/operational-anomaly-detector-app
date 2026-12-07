import { createContext } from "react";
import type {
  AnalysisRun,
  HallucinationSimulationResult,
  RuleThresholds,
  TriageStatus,
} from "@/engine/schemas";

type PendingAction =
  | "idle"
  | "regenerate"
  | "rerun"
  | "simulate"
  | "triage";

export interface RunWorkspaceContextValue {
  commitRun: (run: AnalysisRun) => void;
  commitRunIfToken: (token: number, run: AnalysisRun) => void;
  runActionIfToken: (token: number, action: () => void) => void;
  isDrawerOpen: boolean;
  pending: PendingAction;
  requireActiveRun: () => AnalysisRun;
  revealNonce: number;
  run: AnalysisRun;
  selectedAnomalyId: string | null;
  setError: (message: string | null) => void;
  setIsDrawerOpen: (opened: boolean) => void;
  setRevealNonce: (update: (current: number) => number) => void;
  setSelectedAnomalyId: (anomalyId: string | null) => void;
  setSimulation: (result: HallucinationSimulationResult | null) => void;
  setThresholds: (thresholds: RuleThresholds) => void;
  simulation: HallucinationSimulationResult | null;
  start: (
    action: PendingAction,
    work: (token: number) => Promise<void>,
  ) => void;
  thresholds: RuleThresholds;
  onRerunThresholds: () => void;
  onResetThresholdDefaults: () => void;
  onSaveTriage: (status: TriageStatus, note: string) => void;
}

export const runWorkspaceContext =
  createContext<RunWorkspaceContextValue | null>(null);