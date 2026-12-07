import type { ReactElement } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RunOverviewPage } from "@/components/RunOverviewPage";

const RunOverviewRoute = (): ReactElement => 
  <RunOverviewPage />
;

export const Route = createFileRoute("/runs/$runId/")({
  component: RunOverviewRoute,
});