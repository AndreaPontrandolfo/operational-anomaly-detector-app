import type { ReactElement } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RunThresholdsPage } from "@/components/RunThresholdsPage";

const RunThresholdsRoute = (): ReactElement => 
  <RunThresholdsPage />
;

export const Route = createFileRoute("/runs/$runId/thresholds")({
  component: RunThresholdsRoute,
});