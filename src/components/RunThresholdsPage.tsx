import { type ReactElement, useContext } from "react";
import { ThresholdsPanel } from "@/components/ThresholdsPanel";
import { runWorkspaceContext } from "@/workspace/runWorkspaceContext";

export const RunThresholdsPage = (): ReactElement => {
  const workspace = useContext(runWorkspaceContext);

  if (workspace === null) {
    throw new Error("RunThresholdsPage must render inside RunWorkspaceScope.");
  }

  const {
    onResetThresholdDefaults,
    onRerunThresholds,
    pending,
    run,
    setThresholds,
    thresholds,
  } = workspace;

  return (
    <ThresholdsPanel
      activeRunName={run.name}
      busy={pending !== "idle"}
      rerunLoading={pending === "rerun"}
      savedThresholds={run.thresholds}
      thresholds={thresholds}
      onRerun={onRerunThresholds}
      onResetDefaults={onResetThresholdDefaults}
      onThresholdsChange={setThresholds}
    />
  );
};
